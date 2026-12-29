// Partage de devoirs (code texte, QR, lien meridian://) et sauvegarde .json.
// Tout ce qui est importé est reconstruit champ par champ : rien d'inconnu ne passe.
// Sans accès au DOM (testé avec `npm test`).

import { sameSession } from "./absences.js";
import { parseDay } from "./quick-add.js";

export const LINK_PREFIX = "meridian://homework?d=";
/** « mze-calendar » : ancien nom de l'application, ses sauvegardes restent importables. */
const BACKUP_APPS = ["meridian", "mze-calendar"];
export const MAX_SHARED = 100;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
export const MAX_CODE = 40_000;
/** Au-delà, un QR code devient trop dense pour l'appareil photo d'un téléphone. */
export const MAX_QR_CHARS = 1200;

export const OPTIONAL_TABS = ["homework", "absences", "campus"];
/** Version web : agenda importé depuis un fichier, sans adresse à synchroniser. */
export const FILE_URL = "local:";
export const isFileUrl = (url) => typeof url === "string" && url.startsWith(FILE_URL) && url.length > FILE_URL.length;

/** Version web : le navigateur a refusé la lecture du lien (CORS). */
export const WEB_BLOCKED = "Ton établissement empêche les sites web de lire cet agenda. Les liens directs ADE fonctionnent uniquement dans les applications Android (.apk) et Windows (.msi). Ici, télécharge le fichier .ics de ton agenda, puis importe-le.";

/** Volumes horaires saisis à la main : « 2026-1 » (année, semestre) ou « custom » → heures. */
export const MAX_PERIOD_HOURS = 3000;
export const validPeriodHours = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_PERIOD_HOURS;
export const cleanPeriodHours = (v) => Object.fromEntries(Object.entries(isObject(v) ? v : {})
  .filter(([k, n]) => /^(\d{4}-[12]|custom)$/.test(k) && validPeriodHours(n)).slice(-20));
/** Période choisie à la main, bornes comprises, ou null. */
export const cleanPeriod = (v) => (isObject(v) && parseDay(v.from) && parseDay(v.to) && v.from <= v.to ? { from: v.from, to: v.to } : null);

const LIMITS = { calendars: 50, homework: 5000, absences: 20_000, courses: 20_000 };
/** Place des cours dans une sauvegarde : au-delà, les anciennes versions refuseraient le fichier entier. */
const MAX_SCHEDULE_BYTES = 6 * 1024 * 1024;

/** Texte sans caractères de contrôle ni d'inversion d'écriture ; null si ce n'en est pas un. */
function cleanText(value, max, { multiline = false } = {}) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n")
    .replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g : /[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "").trim();
  return text.length <= max ? text : null;
}
const need = (value) => (value ? value : null);
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const cleanInstant = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(+d) ? null : d.toISOString();
};

// ---------- Partage de devoirs ----------

const toBase64Url = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (code) => new TextDecoder("utf-8", { fatal: true })
  .decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** @param items [{ subject, text, day }] — rien d'autre ne quitte l'appareil. */
export const encodeHomework = (items) =>
  toBase64Url(JSON.stringify([1, items.map((h) => (h.day ? [h.subject, h.text, h.day] : [h.subject, h.text]))]));

/** Accepte le code seul ou le lien complet. Lève une erreur lisible si le contenu est invalide. */
export function decodeHomework(input) {
  let code = String(input ?? "").trim();
  const link = /(?:meridian|mzecal):\/\/homework\/?\?d=([^\s&#]*)/i.exec(code);
  if (link) code = link[1];
  code = code.replace(/\s+/g, "");
  if (!code) throw new Error("Colle d'abord un code.");
  if (code.length > MAX_CODE || !/^[A-Za-z0-9_-]+$/.test(code)) throw new Error("Ce code n'est pas un partage Meridian.");
  let data;
  try { data = JSON.parse(fromBase64Url(code)); }
  catch { throw new Error("Code incomplet ou abîmé : recopie-le en entier."); }
  if (!Array.isArray(data) || !Array.isArray(data[1])) throw new Error("Ce code n'est pas un partage Meridian.");
  if (data[0] !== 1) throw new Error("Ce code vient d'une version plus récente : mets l'application à jour.");
  if (!data[1].length || data[1].length > MAX_SHARED) throw new Error("Ce code ne contient pas de devoir valide.");
  return data[1].map((row) => {
    if (!Array.isArray(row)) throw new Error("Ce code ne contient pas de devoir valide.");
    const subject = need(cleanText(row[0], 300));
    const text = need(cleanText(row[1], 500, { multiline: true }));
    const day = row[2] === undefined ? null : row[2];
    if (!subject || !text || (day !== null && !parseDay(day))) throw new Error("Ce code ne contient pas de devoir valide.");
    return { subject, text, day };
  });
}

// ---------- Sauvegarde ----------

/** Derniers cours connus de chaque agenda : la sauvegarde s'ouvre même sans réseau, ou si l'établissement bloque les sites web. */
function scheduleText(settings, cache) {
  const parts = [];
  let left = MAX_SCHEDULE_BYTES;
  for (const { id } of settings.calendars) {
    const entry = cache?.calendars?.[id];
    if (!entry?.courses?.length) continue;
    const part = `${JSON.stringify(id)}: ${JSON.stringify({ fetchedAt: entry.fetchedAt, courses: entry.courses })}`;
    const size = new TextEncoder().encode(part).length;
    if (size > left) continue;
    left -= size;
    parts.push(part);
  }
  return `{${parts.join(",")}}`;
}

/** `schedule` s'ajoute au format 1 : les versions précédentes l'ignorent et lisent le reste. */
export function makeBackup({ settings, homework, absences, cache }, now = new Date()) {
  const text = JSON.stringify({ app: BACKUP_APPS[0], type: "backup", version: 1, exportedAt: now.toISOString(), settings, homework, absences }, null, 2);
  return `${text.slice(0, -2)},\n  "schedule": ${scheduleText(settings, cache)}\n}`; // sans retour à la ligne : 3 fois plus court
}

const plainUrl = (u) => u.trim().replace(/^webcal:/i, "https:");
/** Deux fichiers importés peuvent porter le même nom (« ADECal.ics ») sans être le même agenda. */
const sameCalendar = (a, b) => plainUrl(a.url) === plainUrl(b.url) && (!isFileUrl(a.url) || a.id === b.id);

function readCalendar(c, files) {
  if (!isObject(c)) return null;
  const id = need(cleanText(c.id, 100)), name = need(cleanText(c.name, 100)), url = need(cleanText(c.url, 2000));
  if (!id || !name || !url || id.includes("|") || !(/^(https?|webcal):\/\/[^\s/]+/i.test(url) || (files && isFileUrl(url)))) return null;
  return { id, name, url, color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "#0A84FF", visible: c.visible !== false };
}

function readHomework(h) {
  if (!isObject(h)) return null;
  const id = need(cleanText(h.id, 200)), subject = need(cleanText(h.subject, 300)), text = need(cleanText(h.text, 500, { multiline: true }));
  const after = cleanInstant(h.after), createdAt = cleanInstant(h.createdAt);
  if (!id || !subject || !text || !after || !createdAt) return null;
  const out = { id, subject, text, done: h.done === true, calendarId: need(cleanText(h.calendarId, 100)), after, createdAt,
    updatedAt: cleanInstant(h.updatedAt) ?? createdAt };
  if (h.dueDate !== undefined && h.dueDate !== null) {
    if (!parseDay(h.dueDate)) return null;
    out.dueDate = h.dueDate;
  }
  return out;
}

function readAbsence(r) {
  if (!isObject(r)) return null;
  const id = need(cleanText(r.id, 1000)), calendarId = need(cleanText(r.calendarId, 100)), subject = need(cleanText(r.subject, 300));
  const start = cleanInstant(r.start), end = cleanInstant(r.end);
  if (!id || !calendarId || !subject || !start || !end || end <= start) return null;
  if (!["present", "unjustified", "justified"].includes(r.status)) return null;
  return { id, calendarId, subject, courseType: need(cleanText(r.courseType, 40)), location: need(cleanText(r.location, 300)),
    start, end, status: r.status, reason: cleanText(r.reason, 200) ?? "", updatedAt: cleanInstant(r.updatedAt) ?? start };
}

/** Date gardée telle qu'écrite : son décalage horaire fait partie de l'identité du cours. */
const cleanDate = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

function readCourse(c) {
  if (!isObject(c)) return null;
  const uid = need(cleanText(c.uid, 1000)), subject = need(cleanText(c.subject, 1000));
  const start = cleanDate(c.start), end = cleanDate(c.end);
  if (!uid || !subject || !start || !end || Date.parse(end) < Date.parse(start)) return null;
  const slot = (x) => Array.isArray(x) && x.length === 2 && x.every((m) => Number.isInteger(m) && m >= 0 && m <= 1440) && x[0] < x[1];
  return { uid, subject, courseType: need(cleanText(c.courseType, 40)), location: need(cleanText(c.location, 1000)),
    details: (Array.isArray(c.details) ? c.details : []).slice(0, 100).map((d) => cleanText(d, 2000)).filter(Boolean),
    start, end, allDay: c.allDay === true, floating: c.floating === true,
    slots: (Array.isArray(c.slots) ? c.slots : []).filter(slot).slice(0, 20).map(([a, b]) => [a, b]) };
}

/** Cours enregistrés : identifiant d'agenda → { fetchedAt, courses }. Absent des anciennes sauvegardes. */
function readSchedule(value, calendars, ignore) {
  const out = new Map();
  if (!isObject(value)) return out;
  for (const { id } of calendars) {
    const entry = Object.hasOwn(value, id) ? value[id] : null;
    if (!isObject(entry) || !Array.isArray(entry.courses) || entry.courses.length > LIMITS.courses || !cleanDate(entry.fetchedAt)) continue;
    const courses = entry.courses.map(readCourse).filter((c) => c || ignore());
    if (!courses.length) continue;
    // Une date future empêcherait toute mise à jour.
    out.set(id, { fetchedAt: Date.parse(entry.fetchedAt) > Date.now() ? new Date().toISOString() : entry.fetchedAt, courses });
  }
  return out;
}

function readPreferences(s) {
  const out = {};
  if (["dark", "light"].includes(s.theme)) out.theme = s.theme;
  if (["local", "reunion"].includes(s.timezone)) out.timezone = s.timezone;
  for (const k of ["hidePast", "showWeekend", "lowData", "fixTimes"]) if (typeof s[k] === "boolean") out[k] = s[k];
  if (s.animations === null || typeof s.animations === "boolean") out.animations = s.animations;
  if (isObject(s.periodHours)) out.periodHours = cleanPeriodHours(s.periodHours);
  if (cleanPeriod(s.customPeriod)) out.customPeriod = cleanPeriod(s.customPeriod);
  if (Array.isArray(s.mobileTabs)) out.mobileTabs = OPTIONAL_TABS.filter((t) => s.mobileTabs.includes(t)).slice(0, 2);
  return out;
}

/** Lit un fichier de sauvegarde. `files` : accepter les agendas venus d'un fichier (web). `ignored` = nombre d'éléments invalides laissés de côté. */
export function readBackup(text, { files = false } = {}) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("Ce fichier n'est pas un .json lisible."); }
  if (!isObject(data) || !BACKUP_APPS.includes(data.app) || data.type !== "backup") throw new Error("Ce fichier n'est pas une sauvegarde Meridian.");
  if (data.version !== 1) throw new Error("Cette sauvegarde vient d'une version plus récente : mets l'application à jour.");
  let ignored = 0;
  const list = (value, max, read) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > max) throw new Error("Cette sauvegarde est abîmée.");
    const seen = new Set();
    return value.map(read).filter((x) => {
      if (x && !seen.has(x.id)) { seen.add(x.id); return true; }
      ignored++;
      return false;
    });
  };
  const settings = isObject(data.settings) ? data.settings : {};
  const calendars = list(settings.calendars, LIMITS.calendars, (c) => readCalendar(c, files));
  return {
    exportedAt: cleanInstant(data.exportedAt),
    calendars,
    schedule: readSchedule(data.schedule, calendars, () => { ignored++; return false; }),
    preferences: readPreferences(settings),
    homework: list(data.homework, LIMITS.homework, readHomework),
    absences: list(data.absences, LIMITS.absences, readAbsence),
    get ignored() { return ignored; },
  };
}

/** Ajoute les nouveaux éléments ; pour un élément commun, garde la version la plus récente. */
function mergeById(local, incoming, isDuplicate) {
  const map = new Map(local.map((x) => [x.id, x]));
  let added = 0, updated = 0;
  for (const x of incoming) {
    const mine = map.get(x.id);
    if (mine) {
      if (new Date(x.updatedAt) > new Date(mine.updatedAt ?? 0)) { map.set(x.id, x); updated++; }
    } else if (!isDuplicate(x, map)) { map.set(x.id, x); added++; }
  }
  return { list: [...map.values()], added, updated };
}

/**
 * Fusionne une sauvegarde dans les données présentes, sans rien supprimer.
 * @param options `newId` : fabrique d'identifiants ; `homeworkKey` : contenu d'un devoir ;
 *   `preferences` : reprendre aussi thème, fuseau, onglets…
 */
export function mergeBackup(local, backup, { newId, homeworkKey, preferences = false }) {
  const calendars = [...local.settings.calendars];
  const ids = new Map(); // identifiant dans la sauvegarde → identifiant ici
  let addedCalendars = 0;
  for (const cal of backup.calendars) {
    const same = calendars.find((c) => sameCalendar(c, cal));
    if (same) { ids.set(cal.id, same.id); continue; }
    // « main » existe dans chaque installation : même identifiant ne veut pas dire même agenda.
    const id = calendars.some((c) => c.id === cal.id) ? newId() : cal.id;
    ids.set(cal.id, id);
    calendars.push({ ...cal, id });
    addedCalendars++;
  }
  const move = (id) => ids.get(id) ?? id;

  // Cours enregistrés : seulement s'ils sont plus récents que ceux d'ici.
  const restored = {};
  for (const [from, { fetchedAt, courses }] of backup.schedule ?? []) {
    const id = move(from), mine = local.cache?.calendars?.[id];
    if (mine && Date.parse(mine.fetchedAt) >= Date.parse(fetchedAt)) continue;
    const { url } = calendars.find((c) => c.id === id);
    restored[id] = { fetchedAt, sourceUrl: url, courses, ...(isFileUrl(url) ? {} : { fromBackup: true }) };
  }

  const incomingHomework = backup.homework.map((h) => ({ ...h, calendarId: h.calendarId && move(h.calendarId) }));
  const known = new Set(local.homework.map(homeworkKey));
  const homework = mergeById(local.homework, incomingHomework, (h) => known.has(homeworkKey(h)));

  const incomingAbsences = backup.absences.map((r) => ({ ...r, calendarId: move(r.calendarId),
    id: r.id.startsWith(`${r.calendarId}|`) ? `${move(r.calendarId)}${r.id.slice(r.calendarId.length)}` : r.id }));
  // Même séance, relevée dans un autre fuseau, ou entière d'un côté et par créneau de l'autre : on garde celle d'ici.
  const overlaps = (r, map) => [...map.values()].some((x) => (x.id.startsWith(`${r.id}|`) || r.id.startsWith(`${x.id}|`) || sameSession(x.id, r.id, { anyPart: true }))
    && new Date(x.start) < new Date(r.end) && new Date(r.start) < new Date(x.end));
  const absences = mergeById(local.absences, incomingAbsences, overlaps);

  return {
    settings: { ...local.settings, ...(preferences ? backup.preferences : {}), calendars },
    homework: homework.list, absences: absences.list, restored,
    stats: { courses: Object.values(restored).reduce((n, e) => n + e.courses.length, 0), calendars: addedCalendars, homework: homework.added, homeworkUpdated: homework.updated,
      absences: absences.added, absencesUpdated: absences.updated },
  };
}
