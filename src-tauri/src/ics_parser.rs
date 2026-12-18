//! Parsing défensif des flux iCalendar (RFC 5545) exportés par ADE, Celcat,
//! Hyperplanning, etc. On ne garde que les `VEVENT` et on convertit toutes
//! les dates vers le fuseau horaire local de l'appareil.

use chrono::{DateTime, Duration, FixedOffset, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};
use chrono_tz::Tz;
use ical::parser::ical::component::IcalEvent;
use ical::property::Property;
use serde::{Deserialize, Serialize};

/// Un cours prêt à être affiché par le frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Course {
    pub uid: String,
    pub subject: String,
    /// CM / TD / TP / DS / Examen / Projet / SAÉ, si détecté.
    pub course_type: Option<String>,
    pub location: Option<String>,
    /// Lignes utiles de DESCRIPTION (enseignant, groupes…), nettoyées.
    pub details: Vec<String>,
    /// Heure locale de l'appareil, sérialisée en RFC 3339 avec décalage.
    pub start: DateTime<FixedOffset>,
    pub end: DateTime<FixedOffset>,
    pub all_day: bool,
}

pub fn parse_calendar(raw: &str) -> Result<Vec<Course>, String> {
    let mut courses = Vec::new();
    for calendar in ical::IcalParser::new(raw.as_bytes()) {
        let calendar =
            calendar.map_err(|_| "Le fichier calendrier est illisible ou corrompu.".to_string())?;
        courses.extend(calendar.events.iter().filter_map(parse_event));
    }
    courses.sort_by_key(|c| c.start);
    Ok(courses)
}

fn parse_event(ev: &IcalEvent) -> Option<Course> {
    let (start, all_day) = parse_dt(prop(ev, "DTSTART")?)?;
    let end = prop(ev, "DTEND")
        .and_then(parse_dt)
        .map(|(d, _)| d)
        .filter(|d| *d > start)
        .unwrap_or_else(|| start + if all_day { Duration::days(1) } else { Duration::hours(1) });

    let subject = prop_text(ev, "SUMMARY")
        .map(|s| collapse_spaces(&s.replace('\n', " ")))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Cours sans titre".to_string());

    let location = prop_text(ev, "LOCATION")
        .map(|s| collapse_spaces(&s.replace('\n', ", ")))
        .filter(|s| !s.is_empty());

    let description = prop_text(ev, "DESCRIPTION").unwrap_or_default();
    let details = description_lines(&description, &subject, location.as_deref());

    let course_type = detect_type(&subject).or_else(|| details.iter().find_map(|l| detect_type(l)));

    let uid = prop_text(ev, "UID")
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("{}-{}", start.timestamp(), subject));

    Some(Course { uid, subject, course_type, location, details, start, end, all_day })
}

// ---------------------------------------------------------------------------
// Propriétés
// ---------------------------------------------------------------------------

fn prop<'a>(ev: &'a IcalEvent, name: &str) -> Option<&'a Property> {
    ev.properties.iter().find(|p| p.name.eq_ignore_ascii_case(name))
}

fn prop_text(ev: &IcalEvent, name: &str) -> Option<String> {
    prop(ev, name)?.value.as_deref().map(|v| unescape(v).trim().to_string())
}

fn param(p: &Property, key: &str) -> Option<String> {
    p.params
        .as_ref()?
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(key))
        .and_then(|(_, v)| v.first().cloned())
}

/// Annule l'échappement iCal : `\n`, `\N`, `\,`, `\;`, `\\`.
pub fn unescape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match chars.next() {
            Some('n') | Some('N') => out.push('\n'),
            Some(other) => out.push(other),
            None => {}
        }
    }
    out.replace("\r\n", "\n").replace('\r', "\n")
}

fn collapse_spaces(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

// ---------------------------------------------------------------------------
// Dates : UTC (`Z`), TZID, flottante ou date seule → heure locale
// ---------------------------------------------------------------------------

fn parse_dt(p: &Property) -> Option<(DateTime<FixedOffset>, bool)> {
    let v = p.value.as_deref()?.trim();

    let is_date = param(p, "VALUE").is_some_and(|x| x.eq_ignore_ascii_case("DATE")) || v.len() == 8;
    if is_date {
        let day = NaiveDate::parse_from_str(&v[..8.min(v.len())], "%Y%m%d").ok()?;
        return Some((local_from_naive(day.and_hms_opt(0, 0, 0)?)?, true));
    }

    if let Some(utc) = v.strip_suffix('Z').or_else(|| v.strip_suffix('z')) {
        let naive = parse_naive(utc)?;
        return Some((Utc.from_utc_datetime(&naive).with_timezone(&Local).fixed_offset(), false));
    }

    let naive = parse_naive(v)?;
    if let Some(tzid) = param(p, "TZID") {
        if let Ok(tz) = tzid.trim_matches('"').parse::<Tz>() {
            if let Some(dt) = tz.from_local_datetime(&naive).earliest() {
                return Some((dt.with_timezone(&Local).fixed_offset(), false));
            }
        }
    }
    // Heure « flottante » ou TZID inconnu (ex. noms Windows) : heure locale.
    Some((local_from_naive(naive)?, false))
}

fn parse_naive(s: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s, "%Y%m%dT%H%M%S")
        .or_else(|_| NaiveDateTime::parse_from_str(s, "%Y%m%dT%H%M"))
        .ok()
}

fn local_from_naive(n: NaiveDateTime) -> Option<DateTime<FixedOffset>> {
    Local.from_local_datetime(&n).earliest().map(|d| d.fixed_offset())
}

// ---------------------------------------------------------------------------
// DESCRIPTION & type de cours
// ---------------------------------------------------------------------------

fn description_lines(desc: &str, subject: &str, location: Option<&str>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for line in desc.lines().map(collapse_spaces) {
        if line.is_empty()
            || is_export_noise(&line)
            || line.eq_ignore_ascii_case(subject)
            || location.is_some_and(|loc| line.eq_ignore_ascii_case(loc))
            || out.iter().any(|l| l.eq_ignore_ascii_case(&line))
        {
            continue;
        }
        out.push(line);
        if out.len() == 4 {
            break;
        }
    }
    out
}

/// Lignes techniques ajoutées par les logiciels d'export.
fn is_export_noise(line: &str) -> bool {
    let low = line.to_lowercase();
    ["(export", "(updated", "(mis à jour", "(modifié", "exporté le", "exported :", "exported:"]
        .iter()
        .any(|k| low.starts_with(k) || low.contains(k))
}

fn detect_type(text: &str) -> Option<String> {
    for token in text.split(|c: char| !c.is_alphanumeric()) {
        let up = token.to_uppercase();
        let label = match up.as_str() {
            "CM" | "TD" | "TP" | "DS" => up.clone(),
            "EXAMEN" | "EXAM" | "PARTIEL" => "Examen".into(),
            "PROJET" => "Projet".into(),
            "SAE" | "SAÉ" => "SAÉ".into(),
            // Groupes du type « TD1 », « TP2a »
            _ if up.len() <= 4
                && ["CM", "TD", "TP"].iter().any(|k| up.starts_with(k))
                && up[2..].chars().next().is_some_and(|c| c.is_ascii_digit()) =>
            {
                up[..2].to_string()
            }
            _ => continue,
        };
        return Some(label);
    }
    None
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = "BEGIN:VCALENDAR\r\n\
METHOD:REQUEST\r\n\
PRODID:-//ADE/version 6.0\r\n\
VERSION:2.0\r\n\
BEGIN:VEVENT\r\n\
DTSTAMP:20261201T100000Z\r\n\
DTSTART:20261218T080000Z\r\n\
DTEND:20261218T100000Z\r\n\
SUMMARY:R1.01 Initiation au développement - TD\r\n\
LOCATION:Amphi A\\, Bât. 2\r\n\
DESCRIPTION:\\n\\nG1-TD1\\nDUPONT Jean\\n(Exporté le:01/12/2026 10:00)\\n\r\n\
UID:ADE60123456789\r\n\
END:VEVENT\r\n\
BEGIN:VEVENT\r\n\
DTSTART;TZID=Europe/Paris:20261218T140000\r\n\
DTEND;TZID=Europe/Paris:20261218T153000\r\n\
SUMMARY:Anglais\r\n\
UID:ADE2\r\n\
END:VEVENT\r\n\
END:VCALENDAR\r\n";

    #[test]
    fn parses_ade_sample() {
        let courses = parse_calendar(SAMPLE).unwrap();
        assert_eq!(courses.len(), 2);
        let c = &courses[0];
        assert_eq!(c.subject, "R1.01 Initiation au développement - TD");
        assert_eq!(c.course_type.as_deref(), Some("TD"));
        assert_eq!(c.location.as_deref(), Some("Amphi A, Bât. 2"));
        assert_eq!(c.details, vec!["G1-TD1", "DUPONT Jean"]);
        assert_eq!(c.start.with_timezone(&Utc).to_rfc3339(), "2026-12-18T08:00:00+00:00");
        assert_eq!((c.end - c.start).num_minutes(), 120);
    }

    #[test]
    fn converts_tzid() {
        let courses = parse_calendar(SAMPLE).unwrap();
        // 14:00 à Paris en hiver = 13:00 UTC
        assert_eq!(courses[1].start.with_timezone(&Utc).to_rfc3339(), "2026-12-18T13:00:00+00:00");
    }

    #[test]
    fn unescapes_ical_sequences() {
        assert_eq!(unescape("a\\,b\\;c\\nd\\\\e"), "a,b;c\nd\\e");
    }

    #[test]
    fn detects_group_types() {
        assert_eq!(detect_type("Groupe TP2"), Some("TP".into()));
        assert_eq!(detect_type("Mathématiques"), None);
    }
}
