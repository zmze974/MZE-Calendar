// Fuseau d'affichage et horaires corrigés, sans accès au DOM (testé avec `npm test`).
//
// L'interface manipule des dates « murales » : des Date dont les accesseurs locaux
// (getHours, getDate, Intl…) donnent l'heure à afficher dans le fuseau choisi.
// `toInstant` fait le chemin inverse, pour l'export.

const REUNION_MS = 4 * 3_600_000; // UTC+4 toute l'année, sans heure d'été
let zone = "local";

export function setZone(value) { zone = value === "reunion" ? "reunion" : "local"; }

/** Champs d'une date lue en UTC, replacés dans une Date locale. */
const fromUtcFields = (u) => new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(),
  u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds(), u.getUTCMilliseconds());

const reunionWall = (d) => fromUtcFields(new Date(d.getTime() + REUNION_MS));

/** Instant réel → heure à afficher. */
export function wall(date) {
  const d = new Date(date);
  return zone === "reunion" ? reunionWall(d) : d;
}

export const now = () => wall(new Date());

/** Heure affichée → instant réel. */
export function toInstant(d) {
  if (zone !== "reunion") return new Date(d);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(),
    d.getSeconds(), d.getMilliseconds()) - REUNION_MS);
}

const dayId = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** Jour à afficher quand « aujourd'hui » passe de `last` à `today` : suit la date, sauf si un autre jour est ouvert. */
export const followDay = (selected, last, today) => (dayId(selected) === dayId(last) ? today : selected);

/** Les heures écrites dans la description sont celles de l'établissement, pas de l'appareil. */
function writtenInReunion(cal) {
  if (zone === "reunion") return true;
  try { return /(^|\.)univ-reunion\.fr$/i.test(new URL(cal.url.replace(/^webcal:/i, "https:")).hostname); }
  catch { return false; }
}

function slotDates(raw, cal, [from, to]) {
  const start = new Date(raw.start);
  if (raw.floating || !writtenInReunion(cal)) {
    const day = raw.floating ? new Date(raw.start.slice(0, 19)) : start;
    const at = (m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m);
    return raw.floating ? [at(from), at(to)] : [wall(at(from)), wall(at(to))];
  }
  const day = new Date(start.getTime() + REUNION_MS);
  const at = (m) => wall(new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 0, m) - REUNION_MS));
  return [at(from), at(to)];
}

/**
 * Cours d'un agenda prêts à afficher, découpés selon `slots` si `fixTimes`.
 * `anchor` (début d'origine) et `session` ne dépendent d'aucun réglage :
 * les devoirs s'y rattachent. `part` = rang du créneau dans la séance.
 */
export function buildCourses(cal, raws, { fixTimes = false } = {}) {
  const out = [];
  const seen = new Set();
  for (const raw of raws) {
    const session = `${cal.id}|${raw.uid}|${raw.start}`;
    // Journée entière ou heure sans fuseau : la date écrite fait foi.
    const read = (v) => (raw.allDay || raw.floating ? new Date(v.slice(0, 19)) : wall(v));
    const base = { ...raw, cal, session, anchor: new Date(raw.start), s: read(raw.start), e: read(raw.end) };
    const slots = fixTimes && !raw.allDay ? (raw.slots ?? []).map((x) => slotDates(raw, cal, x)) : [];
    const unchanged = slots.length === 1 && +slots[0][0] === +base.s && +slots[0][1] === +base.e;
    if (!slots.length || unchanged) {
      out.push({ ...base, key: session, part: 0, sessionStart: base.s, corrected: false });
      if (unchanged) seen.add(signature(base));
      continue;
    }
    slots.forEach(([s, e], part) => {
      const c = { ...base, s, e, part, corrected: true, sessionStart: slots[0][0], original: [base.s, base.e], key: part ? `${session}|${part}` : session };
      // Certains agendas ont déjà un événement par créneau, avec la même description partout.
      const sig = signature(c);
      if (seen.has(sig)) return;
      seen.add(sig);
      out.push(c);
    });
  }
  return out;
}

const signature = (c) => [c.subject, c.location, (c.details ?? []).join("\n"), +c.s, +c.e].join("|");
