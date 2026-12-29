// Ajout rapide d'un devoir : « R315 vendredi TP Wireshark » → matière, date, titre.
// Sans accès au DOM (testé avec `npm test`).

const plain = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const alnum = (s) => plain(s).replace(/[^a-z0-9]/g, "");
const word = (s) => plain(s).replace(/’/g, "'").replace(/^[("'«]+|[)"'»,;:.!?]+$/g, "");

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const SHORT_MONTHS = { jan: 0, janv: 0, fev: 1, fevr: 1, avr: 3, juil: 6, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const monthOf = (w) => (Object.hasOwn(SHORT_MONTHS, w ?? "") ? SHORT_MONTHS[w] : MONTHS.indexOf(w));
/** « exo 3/4 », « pages 10/12 » : des numéros, pas des dates. */
const NUMBERED = new Set(["ex", "exo", "exos", "exercice", "exercices", "page", "pages", "p", "pp", "question", "questions", "q",
  "chapitre", "chapitres", "chap", "partie", "parties", "section", "sections", "n°", "no", "num", "numero", "numeros"]);
/** Trop courants pour désigner une matière à eux seuls. */
const COMMON = new Set(["cours", "devoir", "exercice", "exercices", "rendre", "finir", "faire", "reviser", "revision",
  "projet", "rapport", "chapitre", "pour", "avec", "dans", "introduction", "initiation", "les", "des", "une", "sur"]);

/** « 2027-01-08 » */
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Date locale à minuit, ou null si la date n'existe pas (30 février…). */
export function parseDay(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isoDay(d) === value && +m[1] >= 2000 ? d : null;
}

/** Mots qui annoncent une date. */
const LEADS = new Set(["le", "pour", "avant", "ce"]);

/** Cherche une date à partir du mot `i` : { day, length } ou null. */
function dateAt(words, i, today) {
  const plus = (n) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
  const w = words[i];
  if (w === "aujourd'hui" || w === "aujourdhui") return { day: today, length: 1 };
  if (w === "demain") return { day: plus(1), length: 1 };
  if (w === "apres-demain") return { day: plus(2), length: 1 };
  if (w === "apres" && words[i + 1] === "demain") return { day: plus(2), length: 2 };

  const dow = DAYS.indexOf(w);
  if (dow >= 0) {
    // « vendredi 8 janvier » : la date précise l'emporte.
    const exact = i + 1 < words.length ? dateAt(words, i + 1, today) : null;
    if (exact && /^\d/.test(words[i + 1])) return { day: exact.day, length: exact.length + 1 };
    // « vendredi 15 » : seulement si un vendredi 15 approche, et pas « vendredi 15 exercices ».
    const number = /^(\d{1,2})(?:er)?$/.exec(words[i + 1] ?? "");
    if (number && !NUMBERED.has(words[i + 2])) {
      for (let k = 0; k <= 62; k++) if (plus(k).getDate() === +number[1] && plus(k).getDay() === dow) return { day: plus(k), length: 2 };
    }
    return { day: plus((dow - today.getDay() + 6) % 7 + 1), length: words[i + 1] === "prochain" ? 2 : 1 };
  }

  if (w === "dans" && /^\d{1,2}$/.test(words[i + 1] ?? "") && /^(jours?|semaines?)$/.test(words[i + 2] ?? "")) {
    return { day: plus(+words[i + 1] * (words[i + 2].startsWith("s") ? 7 : 1)), length: 3 };
  }

  let d, m, y, length;
  const slash = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(w);
  if (slash) { [d, m, y, length] = [+slash[1], +slash[2], slash[3], 1]; }
  else if (/^\d{1,2}(er)?$/.test(w) && monthOf(words[i + 1]) >= 0) {
    [d, m, y, length] = [parseInt(w, 10), monthOf(words[i + 1]) + 1, undefined, 2];
    if (/^20\d{2}$/.test(words[i + 2] ?? "")) { y = words[i + 2]; length = 3; }
  } else return null;
  const at = (year) => parseDay(`${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  if (y) { const day = at(y.length === 2 ? 2000 + +y : +y); return day && { day, length }; }
  const thisYear = at(today.getFullYear());
  const day = thisYear && thisYear >= today ? thisYear : at(today.getFullYear() + 1);
  return day && { day, length };
}

/** Code d'une matière : « R3.15 Réseaux » → « r315 », « SAÉ 1.01 … » → « sae101 ». */
function codeOf(subject) {
  const m = /^([a-z]{1,4})[\s.-]?(\d+(?:\.\d+)*)/.exec(plain(subject));
  return m ? alnum(m[0]) : null;
}

/** @param subjects [{ subject, … }], du plus probable au moins probable. */
function findSubject(words, free, subjects) {
  for (let i = 0; i < words.length; i++) {
    for (const length of [2, 1]) {
      const span = Array.from({ length }, (_, k) => i + k);
      if (!span.every((k) => k < words.length && free(k))) continue;
      const code = span.map((k) => alnum(words[k])).join("");
      const match = /\d/.test(code) && subjects.find((s) => codeOf(s.subject) === code);
      if (match) return { match, used: span };
    }
  }
  let best = null;
  for (const match of subjects) {
    const names = plain(match.subject).split(/[^a-z0-9]+/).filter((n) => n.length >= 3 && !COMMON.has(n));
    const used = words.map((w, i) => ({ w: alnum(w), i })).filter(({ w, i }) =>
      free(i) && w.length >= 3 && !COMMON.has(w) && names.some((n) => n === w || (w.length >= 4 && n.startsWith(w))));
    const score = used.reduce((n, { w }) => n + w.length, 0);
    if (score && score > (best?.score ?? 0)) best = { match, score, used: used.map((u) => u.i) };
  }
  return best;
}

/**
 * @returns {{ match: object|null, day: string|null, text: string }}
 *   `match` : élément de `subjects` ; `day` : « AAAA-MM-JJ ».
 */
export function parseQuick(input, { today, subjects = [] }) {
  const tokens = input.trim().split(/\s+/).filter(Boolean);
  const words = tokens.map(word);
  const used = new Set();
  let day = null;
  // « 3/4 » seul est ambigu : une date écrite plus clairement ailleurs dans la phrase l'emporte.
  const all = words.map((_, i) => i);
  const unclear = (i) => /^\d{1,2}\/\d{1,2}$/.test(words[i]) && !LEADS.has(words[i - 1]);
  for (const i of [...all.filter((i) => !unclear(i)), ...all.filter((i) => unclear(i) && !NUMBERED.has(words[i - 1]))]) {
    if (day) break;
    const found = dateAt(words, i, today);
    if (!found) continue;
    day = isoDay(found.day);
    let from = i;
    while (from > 0 && LEADS.has(words[from - 1])) from--;
    for (let k = from; k < i + found.length; k++) used.add(k);
  }
  const subject = findSubject(words, (i) => !used.has(i), subjects);
  for (const i of subject?.used ?? []) used.add(i);
  const text = tokens.filter((_, i) => !used.has(i)).join(" ").replace(/^[\s:,;–—-]+|[\s:,;–—-]+$/g, "");
  return { match: subject?.match ?? null, day, text: text && text[0].toUpperCase() + text.slice(1) };
}
