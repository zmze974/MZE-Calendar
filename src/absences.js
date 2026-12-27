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

/**
 * Relevé d'un cours. Une séance marquée entière puis découpée par « Corriger les
 * horaires » garde un seul relevé, valable pour chacun de ses créneaux.
 */
export function findRecord(records, course, startInstant) {
  return records.find((r) => r.id === course.key)
    ?? (course.part ? records.find((r) => r.id === course.session && new Date(r.end) > startInstant) : undefined);
}

/** Ajoute ou modifie le relevé d'un cours, sans jamais compter deux fois les mêmes heures. */
export function setRecord(records, course, status, { s, e, reason }, now) {
  const old = findRecord(records, course, s);
  const record = makeRecord(course, status, { s, e, reason }, now);
  if (old && course.corrected) Object.assign(record, { id: old.id, start: old.start, end: old.end });
  // Séance entière : elle remplace les relevés créneau par créneau.
  const replaced = (r) => r.id === record.id || (!course.corrected && r.id.startsWith(`${course.session}|`));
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

/** Cumul des absences ; les présences ne comptent que dans `present`. */
export function totals(records) {
  const t = { unjustified: 0, justified: 0, total: 0, count: 0, present: 0 };
  for (const r of records) {
    if (!isAbsence(r)) { t.present++; continue; }
    const ms = durationMs(r);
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
