//! Parsing défensif des flux iCalendar (RFC 5545) exportés par ADE, Celcat,
//! Hyperplanning, etc. On ne garde que les `VEVENT` et on convertit toutes
//! les dates vers le fuseau horaire local de l'appareil.

use std::sync::OnceLock;

use chrono::{DateTime, Datelike, Duration, FixedOffset, Local, NaiveDate, NaiveDateTime, TimeZone, Utc};
use chrono_tz::Tz;
use ical::parser::ical::component::IcalEvent;
use ical::property::Property;
use regex::Regex;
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
    /// Heure écrite sans fuseau : à afficher telle quelle.
    #[serde(default)]
    pub floating: bool,
    /// Plages horaires écrites dans DESCRIPTION, en minutes depuis minuit.
    #[serde(default)]
    pub slots: Vec<[u16; 2]>,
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
    let dtstart = prop(ev, "DTSTART")?;
    let (start, all_day) = parse_dt(dtstart)?;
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

    let slots = if all_day { Vec::new() } else { time_slots(&description, start) };
    let floating = !all_day && is_floating(dtstart);

    let uid = prop_text(ev, "UID")
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("{}-{}", start.timestamp(), subject));

    Some(Course { uid, subject, course_type, location, details, start, end, all_day, floating, slots })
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
        let day = NaiveDate::parse_from_str(v.get(..8.min(v.len()))?, "%Y%m%d").ok()?;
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

/// Ni `Z`, ni TZID reconnu : `parse_dt` a supposé l'heure de l'appareil.
fn is_floating(p: &Property) -> bool {
    let utc = p.value.as_deref().is_some_and(|v| v.trim().ends_with(['Z', 'z']));
    let known_zone = param(p, "TZID").is_some_and(|t| t.trim_matches('"').parse::<Tz>().is_ok());
    !utc && !known_zone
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
// Horaires écrits dans la description
// ---------------------------------------------------------------------------

fn regex(cell: &'static OnceLock<Regex>, pattern: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pattern).expect("expression régulière valide"))
}

/// Plages du type « 10h à 11h50 et 13h20 à 14h15 », « 8h-10h », « 13:30 - 15:00 ».
/// Au moindre doute (plages qui se chevauchent, horaires par groupe), liste vide :
/// mieux vaut l'horaire de l'agenda qu'une mauvaise correction.
fn time_slots(desc: &str, start: DateTime<FixedOffset>) -> Vec<[u16; 2]> {
    static RANGE: OnceLock<Regex> = OnceLock::new();
    static DATE: OnceLock<Regex> = OnceLock::new();
    static GROUP: OnceLock<Regex> = OnceLock::new();
    const TIME: &str = r"(\d{1,2})\s*(?:h(?:eures?)?|h([0-5]\d)|:([0-5]\d))";
    let range = regex(&RANGE, &format!(r"(?i)\b{TIME}\s*(?:à|a|jusqu['’]à|-|–|—|→|/)\s*{TIME}\b"));
    let date = regex(&DATE, r"\b(\d{1,2})/(\d{1,2})(?:/\d{2,4})?\b");
    let group = regex(&GROUP, r"(?i)\b(?:td|tp|gr?|groupe)\s*\d+\w*");

    let low = desc.to_lowercase();
    if ["déplac", "deplac", "report"].iter().any(|k| low.contains(k)) {
        return Vec::new(); // rien ne dit laquelle des plages est la bonne
    }
    // Jour du cours, en heure locale comme à La Réunion.
    let days = [start.date_naive(), (start.with_timezone(&Utc) + Duration::hours(4)).date_naive()];
    let mut slots: Vec<[u16; 2]> = Vec::new();
    let mut groups: Vec<String> = Vec::new();

    for line in desc.lines().filter(|l| !is_export_noise(l)) {
        // « le 12/01 de 10h à 12h » : ne concerne que ce jour-là.
        let mut dates = date.captures_iter(line).filter_map(|c| Some((c[1].parse().ok()?, c[2].parse().ok()?))).peekable();
        if dates.peek().is_some() && !dates.any(|(d, m): (u32, u32)| days.iter().any(|x| (x.day(), x.month()) == (d, m))) {
            continue;
        }
        let mut previous_end = 0;
        for found in range.captures_iter(line) {
            let whole = found.get(0).expect("groupe 0");
            let before = line[previous_end..whole.start()].to_lowercase();
            previous_end = whole.end();
            if ["au lieu d", "initialement", "et non", "annul", "sauf", "pause", "avant", "ouvert"].iter().any(|k| before.contains(k)) {
                continue;
            }
            if let Some(g) = group.find_iter(&before).last() {
                let g = g.as_str().split_whitespace().collect::<String>();
                if !groups.contains(&g) {
                    groups.push(g);
                }
            }
            let minutes = |h: usize| -> Option<u16> {
                let min = found.get(h + 1).or(found.get(h + 2)).map_or(Ok(0), |m| m.as_str().parse::<u16>()).ok()?;
                Some(found[h].parse::<u16>().ok()? * 60 + min)
            };
            let (Some(from), Some(to)) = (minutes(1), minutes(4)) else { continue };
            let plausible = from >= 6 * 60 && to <= 23 * 60 && to >= from + 15 && to - from <= 10 * 60;
            if plausible && !slots.contains(&[from, to]) {
                slots.push([from, to]);
            }
        }
    }
    slots.sort_unstable();
    if groups.len() > 1 || slots.windows(2).any(|w| w[1][0] < w[0][1]) {
        return Vec::new();
    }
    slots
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
        assert!(!c.floating && !courses[1].floating);
    }

    /// Même fichier et même résultat attendu que tests/ics-parser.test.mjs (version web).
    #[test]
    fn matches_shared_reference() {
        let courses = parse_calendar(include_str!("../../tests/fixtures/agenda.ics")).unwrap();
        let utc = |d: DateTime<FixedOffset>| d.with_timezone(&Utc).to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        let got: Vec<serde_json::Value> = courses
            .iter()
            .map(|c| {
                let mut v = serde_json::to_value(c).unwrap();
                v["start"] = utc(c.start).into();
                v["end"] = utc(c.end).into();
                v
            })
            .collect();
        let expected: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../tests/fixtures/agenda.json")).unwrap();
        assert_eq!(got, expected);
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

    fn slots(desc: &str) -> Vec<[u16; 2]> {
        time_slots(desc, "2026-12-14T08:00:00+04:00".parse().unwrap())
    }

    #[test]
    fn finds_written_time_slots() {
        let expected = vec![[600, 710], [800, 855]];
        for desc in [
            "10h à 11h50 et 13h20 à 14h15",
            "TP Réseaux\nDe 10H00 à 11H50\nPuis de 13h20 à 14h15\nDUPONT Jean",
            "10h-11h50 / 13h20-14h15",
            "10:00 - 11:50, 13:20 – 14:15",
            "Le 14/12 : 13h20 à 14h15 et 10h à 11h50",
        ] {
            assert_eq!(slots(desc), expected, "{desc}");
        }
        assert_eq!(slots("8h à 10h"), vec![[480, 600]]);
        assert_eq!(slots("8 heures à 10 heures"), vec![[480, 600]]);
    }

    #[test]
    fn ignores_doubtful_times() {
        for desc in [
            "G1-TD1\nDUPONT Jean",
            "Salle 10-12",
            "Durée 2h",
            "(Exporté le:01/12/2026 10:00-12:00)",
            "Le 15/12 de 10h à 12h",
            "TD1 : 10h à 12h, TD2 : 13h à 15h",
            "10h à 12h et 11h à 13h",
            "12h à 10h",
            "25h à 26h",
            "Pause de 11h50 à 13h20",
            "10h à 12h déplacé à 14h - 16h",
            "Bâtiment ouvert de 7h à 19h",
        ] {
            assert!(slots(desc).is_empty(), "{desc} → {:?}", slots(desc));
        }
        assert_eq!(slots("avant : 8h-10h, maintenant : 10h-12h"), vec![[600, 720]]);
        assert_eq!(slots("13h à 15h au lieu de 10h à 12h"), vec![[780, 900]]);
    }

    /// Une date abîmée fait ignorer l'événement, sans jamais fermer l'application.
    #[test]
    fn survives_malformed_dates() {
        for date in ["2026121é", "é2026121", "20261é", "", "é", "20261218Té80000", "99999999T999999Z"] {
            for name in ["DTSTART", "DTSTART;VALUE=DATE", "DTEND"] {
                let raw = SAMPLE.replacen(if name == "DTEND" { "DTEND:20261218T100000Z" } else { "DTSTART:20261218T080000Z" }, &format!("{name}:{date}"), 1);
                assert!(!parse_calendar(&raw).unwrap().is_empty(), "{name}:{date}");
            }
        }
    }

    #[test]
    fn detects_group_types() {
        assert_eq!(detect_type("Groupe TP2"), Some("TP".into()));
        assert_eq!(detect_type("Mathématiques"), None);
    }
}
