// Calculs du suivi des absences, sans accès au DOM (testé avec `npm test`).
//
// Un relevé garde une copie du cours (matière, horaires) : il reste juste même
// quand l'université retire les cours passés de l'agenda.

export const STATUS = {
  present: "Présent",
  unjustified: "Absent non justifié",
  justified: "Absent justifié",
};

export const isAbsence = (r) => r.status !== "present";
export const durationMs = (r) => Math.max(0, new Date(r.end) - new Date(r.start)) || 0;

/** Nouveau relevé pour un cours. `s` et `e` sont des instants réels. */
export function makeRecord(course, status, { s, e, reason = "" }, now = new Date()) {
  return {
    id: course.key, calendarId: course.cal.id, subject: course.subject, courseType: course.courseType ?? null,
    location: course.location ?? null, start: s.toISOString(), end: e.toISOString(),
    status, reason: status === "justified" ? reason.trim() : "", updatedAt: now.toISOString(),
  };
}

/** Identifiant d'un cours : « agenda|uid|début avec décalage horaire[|créneau] ». */
const COURSE_ID = /^(.*)\|(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(Z|[+-]\d\d:\d\d)(?:\|(\d+))?$/s;

/**
 * Le début est écrit dans le fuseau de l'appareil : après un voyage, le même cours a un autre
 * identifiant. On compare donc l'instant, ou l'heure écrite pour un agenda sans fuseau.
 */
export function sameSession(a, b, { anyPart = false } = {}) {
  if (a === b) return true;
  const x = COURSE_ID.exec(a), y = x && COURSE_ID.exec(b);
  return !!y && x[1] === y[1] && (anyPart || x[4] === y[4])
    && (x[2] === y[2] || Date.parse(x[2] + x[3]) === Date.parse(y[2] + y[3]));
}

/**
 * Relevé d'un cours. Une séance marquée entière puis découpée par « Corriger les
 * horaires » garde un seul relevé, valable pour chacun de ses créneaux.
 */
export function findRecord(records, course, startInstant) {
  return records.find((r) => r.id === course.key)
    ?? records.find((r) => sameSession(r.id, course.key))
    ?? (course.part ? records.find((r) => sameSession(r.id, course.session) && new Date(r.end) > startInstant) : undefined);
}

/** Ajoute ou modifie le relevé d'un cours, sans jamais compter deux fois les mêmes heures. */
export function setRecord(records, course, status, { s, e, reason }, now) {
  const old = findRecord(records, course, s);
  const record = makeRecord(course, status, { s, e, reason }, now);
  if (old && course.corrected) Object.assign(record, { id: old.id, start: old.start, end: old.end });
  // Séance entière : elle remplace les relevés créneau par créneau.
  const replaced = (r) => r === old || r.id === record.id
    || (!course.corrected && (r.id.startsWith(`${course.session}|`) || sameSession(r.id, course.session, { anyPart: true })));
  return [...records.filter((r) => !replaced(r)), record];
}

/** @param filter "absent" | "unjustified" | "justified" | "present" ; `since` = Date ou null */
export function filterRecords(records, { filter = "absent", subject = "", since = null } = {}, subjectKey = (s) => s) {
  return records
    .filter((r) => (filter === "absent" ? isAbsence(r) : r.status === filter))
    .filter((r) => !subject || subjectKey(r.subject) === subject)
    .filter((r) => !since || new Date(r.start) >= since)
    .sort((a, b) => new Date(b.start) - new Date(a.start));
}

/**
 * Cumul des absences ; les présences ne comptent que dans `present`. Deux cours manqués en même
 * temps (deux groupes dans l'agenda) comptent une seule fois, comme dans `courseHours`.
 */
export function totals(records) {
  const t = { unjustified: 0, justified: 0, total: 0, count: 0, present: 0 };
  let covered = 0;
  for (const r of [...records].sort((a, b) => new Date(a.start) - new Date(b.start))) {
    if (!isAbsence(r)) { t.present++; continue; }
    let ms = durationMs(r);
    if (!isManual(r)) { // une saisie libre n'a pas d'heure de début réelle
      const end = +new Date(r.end);
      ms = Math.min(ms, Math.max(0, end - covered));
      covered = Math.max(covered, end);
    }
    t[r.status] += ms;
    t.total += ms;
    t.count++;
  }
  return t;
}

/** Absences regroupées par matière (CM, TD et TP ensemble), la plus manquée d'abord. */
export function bySubject(records, subjectKey) {
  const map = new Map();
  for (const r of records.filter(isAbsence)) {
    const key = subjectKey(r.subject);
    if (!map.has(key)) map.set(key, { key, subject: r.subject, records: [] });
    map.get(key).records.push(r);
  }
  return [...map.values()].map(({ records: list, ...g }) => ({ ...g, ...totals(list) }))
    .sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject, "fr"));
}

// ---------- Ajout manuel ----------

/** Absence saisie à la main, sans cours correspondant dans l'agenda. */
export const MANUAL = "manual";
export const isManual = (r) => r.calendarId === MANUAL;
export const NO_SUBJECT = "Matière non précisée";
export const MAX_MANUAL_HOURS = 12;

/** « 2 », « 1,5 », « 1h30 », « 2 h » → heures, ou null si ce n'est pas une durée entre 0 et 12 h. */
export function parseHours(text) {
  const m = /^(\d{1,2})(?:[.,](\d{1,2})|\s*h\s*([0-5]\d)?)?$/i.exec(String(text ?? "").trim());
  if (!m) return null;
  const hours = m[3] ? Number(m[1]) + Number(m[3]) / 60 : Number(`${m[1]}.${m[2] ?? 0}`);
  return hours > 0 && hours <= MAX_MANUAL_HOURS ? hours : null;
}

/** @param start instant réel ; seuls le jour et la durée sont affichés pour ces absences. */
export function manualRecord({ id, start, hours, subject = "", status }, now = new Date()) {
  return {
    id: `${MANUAL}|${id}`, calendarId: MANUAL, subject: subject.trim() || NO_SUBJECT, courseType: null, location: null,
    start: start.toISOString(), end: new Date(start.getTime() + Math.round(hours * 60) * 60_000).toISOString(),
    status, reason: "", updatedAt: now.toISOString(),
  };
}

// ---------- Semestres et seuils ----------

/**
 * Semestres de l'année universitaire d'un jour donné. À La Réunion, les cours vont de mi-août à
 * mi-décembre, puis de mi-janvier à fin juin : on coupe pendant les vacances, sans jour oublié.
 */
export function semesters(day) {
  const y = day.getFullYear() - (day.getMonth() < 7 ? 1 : 0);
  return [
    { id: `${y}-1`, n: 1, from: new Date(y, 7, 1), to: new Date(y + 1, 0, 1) },
    { id: `${y}-2`, n: 2, from: new Date(y + 1, 0, 1), to: new Date(y + 1, 7, 1) },
  ];
}

export const currentSemester = (day) => semesters(day).find((s) => day >= s.from && day < s.to);

/** Heures de cours entre deux dates. Deux cours en même temps ne comptent qu'une fois. */
export function courseHours(courses, { from, to }) {
  const list = courses.filter((c) => !c.allDay && c.s >= from && c.s < to && c.e > c.s).sort((a, b) => a.s - b.s);
  let ms = 0, end = 0;
  for (const c of list) {
    ms += Math.max(0, c.e - Math.max(+c.s, end));
    end = Math.max(end, +c.e);
  }
  return { ms, first: list[0]?.s ?? null, last: list.at(-1)?.s ?? null };
}

/** Une jauge passe à l'orange à partir de 80 % du seuil. */
const NEAR = 0.8;

/** Seuils : 5 % d'absences non justifiées, 10 % d'absences au total. `totalMs` : volume du semestre. Vide s'il est inconnu. */
export function quotas(records, totalMs) {
  if (!(totalMs > 0)) return [];
  const t = totals(records);
  return [[5, t.unjustified], [10, t.total]].map(([limit, ms]) => {
    const limitMs = totalMs * limit / 100;
    return { limit, ms, totalMs, limitMs, percent: ms / totalMs * 100, leftMs: Math.max(0, limitMs - ms),
      level: ms > limitMs ? "over" : ms >= limitMs * NEAR ? "near" : "ok" };
  });
}
