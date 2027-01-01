// Événements et actualités du campus. Sans accès au DOM (testé avec `npm test`).

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}\+04:00)?$/;
/** Un article n'a pas de date de fin : il reste affiché un mois après sa publication. */
const NEWS_DAYS = 30;

const isText = (v, max) => typeof v === "string" && v.trim() !== "" && v.length <= max;
const isDate = (v) => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));

function isItem(x) {
  return x && isText(x.id, 100) && ["event", "news"].includes(x.type) && isText(x.title, 200) && isText(x.summary, 400) && isText(x.campus, 100)
    && isDate(x.start) && (x.end === undefined || isDate(x.end)) && (x.url === undefined || (isText(x.url, 500) && /^https:\/\//.test(x.url)));
}

/** Fichier reçu du site : seulement ce qui a la bonne forme. null s'il est inutilisable. */
export function readCampus(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.items) || !isDate(data.updatedAt)) return null;
  const items = data.items.slice(0, 200).filter(isItem);
  return items.length || !data.items.length ? { campus: isText(data.campus, 100) ? data.campus : "", updatedAt: data.updatedAt, items } : null;
}

/** « on », « past » (grisé, le lendemain de la fin), ou null (retiré ensuite). Les deux dates sont des débuts de journée. */
export function freshness(type, lastDay, today) {
  const age = Math.round((today - lastDay) / DAY_MS) - (type === "news" ? NEWS_DAYS - 1 : 0);
  return age <= 0 ? "on" : age === 1 ? "past" : null;
}
