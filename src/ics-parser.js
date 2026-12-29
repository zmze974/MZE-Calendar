// Lecture des fichiers .ics pour la version web, sans accès au DOM.
// Même comportement que src-tauri/src/ics_parser.rs : les deux sont testés sur
// tests/fixtures/agenda.ics. Toute correction doit être faite des deux côtés.

const HOUR = 3_600_000;
const pad = (n, size = 2) => String(n).padStart(size, "0");
const collapse = (s) => s.split(/\s+/).filter(Boolean).join(" ");

/** Date locale avec décalage (« …T10:00:00+04:00 »), comme le backend Rust : les
 *  identifiants des cours en dépendent, donc aussi les sauvegardes entre appareils. */
export function localIso(d) {
  const off = -d.getTimezoneOffset();
  const zone = off === 0 ? "Z" : `${off < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${zone}`;
}

/** « NOM;PARAM="a:b":valeur » → { name, params, value } */
function parseLine(line) {
  let quoted = false, colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ":" && !quoted) { colon = i; break; }
  }
  if (colon < 0) return null;
  const [name, ...params] = line.slice(0, colon).match(/(?:[^;"]|"[^"]*")+/g) ?? [""];
  return {
    name: name.toUpperCase(),
    params: Object.fromEntries(params.map((p) => {
      const eq = p.indexOf("=");
      return [p.slice(0, eq).toUpperCase(), p.slice(eq + 1).replace(/^"|"$/g, "")];
    })),
    value: line.slice(colon + 1),
  };
}

export function unescape(s) {
  return s.replace(/\\([\s\S]?)/g, (_, c) => (c === "n" || c === "N" ? "\n" : c)).replace(/\r\n?/g, "\n");
}

// ---------- Dates ----------

const zones = new Map();
function zoneFormat(tz) {
  if (!zones.has(tz)) {
    let format = null;
    try {
      format = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric",
        day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    } catch {} // nom inconnu, par exemple un fuseau Windows
    zones.set(tz, format);
  }
  return zones.get(tz);
}

/** Heure écrite dans un fuseau → instant réel. */
function fromZone(fields, format) {
  const target = Date.UTC(...fields);
  const offset = (t) => {
    const p = Object.fromEntries(format.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  // Heure répétée à la fin de l'heure d'été : la première des deux, comme en Rust.
  const found = [target - offset(target - 24 * HOUR), target - offset(target + 24 * HOUR)].filter((t) => t + offset(t) === target);
  return found.length ? new Date(Math.min(...found)) : null;
}

function parseDate(p) {
  const v = p?.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(v ?? "");
  if (!m) return null;
  const fields = [+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)];
  const check = new Date(Date.UTC(...fields));
  if (check.getUTCMonth() !== fields[1] || check.getUTCDate() !== fields[2] || fields[3] > 23 || fields[4] > 59) return null;
  if (!m[4] || p.params.VALUE?.toUpperCase() === "DATE") return { date: new Date(fields[0], fields[1], fields[2]), allDay: true, floating: false };
  if (m[7]) return { date: check, allDay: false, floating: false };
  const format = p.params.TZID ? zoneFormat(p.params.TZID) : null;
  const zoned = format && fromZone(fields, format);
  return { date: zoned || new Date(...fields), allDay: false, floating: !format };
}

// ---------- Description et type de cours ----------

const NOISE = ["(export", "(updated", "(mis à jour", "(modifié", "exporté le", "exported :", "exported:"];
const isNoise = (line) => { const low = line.toLowerCase(); return NOISE.some((k) => low.includes(k)); };

function descriptionLines(desc, subject, location) {
  const out = [];
  const same = (a, b) => a.toLowerCase() === b?.toLowerCase();
  for (const line of desc.split("\n").map(collapse)) {
    if (!line || isNoise(line) || same(line, subject) || same(line, location) || out.some((l) => same(l, line))) continue;
    out.push(line);
    if (out.length === 4) break;
  }
  return out;
}

const TYPES = { CM: "CM", TD: "TD", TP: "TP", DS: "DS", EXAMEN: "Examen", EXAM: "Examen", PARTIEL: "Examen", PROJET: "Projet", SAE: "SAÉ", "SAÉ": "SAÉ" };
export function detectType(text) {
  for (const token of text.split(/[^\p{L}\p{N}]+/u)) {
    const up = token.toUpperCase();
    if (Object.hasOwn(TYPES, up)) return TYPES[up];
    const group = up.length <= 4 && /^(CM|TD|TP)\d/.exec(up); // « TD1 », « TP2a »
    if (group) return group[1];
  }
  return null;
}

// ---------- Horaires écrits dans la description ----------

const TIME = String.raw`(\d{1,2})\s*(?:h(?:eures?)?|h([0-5]\d)|:([0-5]\d))`;
const RANGE = new RegExp(String.raw`\b${TIME}\s*(?:à|a|jusqu['’]à|-|–|—|→|/)\s*${TIME}\b`, "gi");
const DATE = /\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/g;
const GROUP = /\b(?:td|tp|gr?|groupe)\s*\d+\w*/gi;
const NOT_KEPT = ["au lieu d", "initialement", "et non", "annul", "sauf", "pause", "avant", "ouvert"];

/** Plages en minutes depuis minuit. Au moindre doute, liste vide. */
export function timeSlots(desc, start) {
  if (/d[ée]plac|report/i.test(desc)) return []; // rien ne dit laquelle des plages est la bonne
  const reunion = new Date(start.getTime() + 4 * HOUR);
  const days = [[start.getDate(), start.getMonth() + 1], [reunion.getUTCDate(), reunion.getUTCMonth() + 1]];
  const slots = [], groups = new Set();
  for (const line of desc.split("\n").filter((l) => !isNoise(l))) {
    const dates = [...line.matchAll(DATE)];
    if (dates.length && !dates.some((d) => days.some(([day, month]) => day === +d[1] && month === +d[2]))) continue;
    let previousEnd = 0;
    for (const found of line.matchAll(RANGE)) {
      const before = line.slice(previousEnd, found.index).toLowerCase();
      previousEnd = found.index + found[0].length;
      if (NOT_KEPT.some((k) => before.includes(k))) continue;
      const group = before.match(GROUP)?.at(-1);
      if (group) groups.add(group.replace(/\s+/g, ""));
      const minutes = (i) => +found[i] * 60 + +(found[i + 1] ?? found[i + 2] ?? 0);
      const from = minutes(1), to = minutes(4);
      const plausible = from >= 360 && to <= 1380 && to >= from + 15 && to - from <= 600;
      if (plausible && !slots.some(([a, b]) => a === from && b === to)) slots.push([from, to]);
    }
  }
  slots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (groups.size > 1 || slots.some((s, i) => i && s[0] < slots[i - 1][1])) return [];
  return slots;
}

// ---------- Calendrier ----------

function parseEvent(props) {
  const prop = (name) => props.find((p) => p.name === name);
  const text = (name) => { const p = prop(name); return p ? unescape(p.value).trim() : null; };
  const start = parseDate(prop("DTSTART"));
  if (!start) return null;
  const { date, allDay, floating } = start;
  const written = parseDate(prop("DTEND"))?.date;
  const end = written > date ? written : new Date(+date + (allDay ? 24 : 1) * HOUR);
  const subject = collapse(text("SUMMARY") ?? "") || "Cours sans titre";
  const location = collapse((text("LOCATION") ?? "").replace(/\n/g, ", ")) || null;
  const description = text("DESCRIPTION") ?? "";
  const details = descriptionLines(description, subject, location);
  return {
    uid: text("UID") || `${Math.floor(date / 1000)}-${subject}`,
    subject,
    courseType: [subject, ...details].map(detectType).find(Boolean) ?? null,
    location, details, start: localIso(date), end: localIso(end), allDay, floating,
    slots: allDay ? [] : timeSlots(description, date),
  };
}

/** Lève une erreur (texte lisible) si ce n'est pas un calendrier. */
export function parseCalendar(raw) {
  if (!raw.includes("BEGIN:VCALENDAR")) throw new Error("Ce fichier n'est pas un calendrier .ics.");
  const courses = [];
  let event = null, nested = 0;
  // Les lignes longues sont repliées : la suite commence par un espace.
  for (const line of raw.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n")) {
    const p = parseLine(line);
    if (!p) continue;
    const kind = p.value.trim().toUpperCase();
    if (p.name === "BEGIN") {
      if (event) nested++; // VALARM : ses champs ne sont pas ceux du cours
      else if (kind === "VEVENT") event = [];
    } else if (p.name === "END") {
      if (nested) nested--;
      else if (event) { const c = parseEvent(event); if (c) courses.push(c); event = null; }
    } else if (event && !nested) event.push(p);
  }
  return courses.sort((a, b) => new Date(a.start) - new Date(b.start));
}
