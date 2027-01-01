// Relève les événements et actualités des sites publics, tous les deux jours (pages.yml) :
//   node scripts/campus.mjs dist-web/campus-live.json
// Rien n'est écrit à la main. Sans date sûre, un événement n'est pas annoncé.
import { X509Certificate } from "node:crypto";
import { writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import { freshness, readCampus } from "../src/campus.js";

const UNIV = "https://www.univ-reunion.fr/wp-json/wp/v2";
const IUT = "https://iut.univ-reunion.fr/?type=100";
const EFS = "https://oudonner.api.efs.sante.fr/carto-api/v3/samplingcollection/searchbypostcode";
const PUBLISHED = "https://zmze974.github.io/Meridian/campus-live.json";
const POSTCODES = ["97490", "97430", "97410"]; // Moufia, Tampon, Terre-Sainte
const NEWS = ["Vie étudiante", "Institutionnel", "Sport", "Santé", "Art et culture", "Éco-campus", "Entrepreneuriat", "Numérique", "Égalité", "Orientation"];
const MAX_NEWS = 12; // par site
const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
const DAY_MS = 86_400_000;

// ---------- Lecture des textes ----------

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à" };
export const plain = (html) => String(html ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/gi, " ")
  .replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (all, dec, hex, name) => (dec ? String.fromCodePoint(dec) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name] ?? all))
  .replace(/\s+/g, " ").trim();
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);

const two = (n) => String(n).padStart(2, "0");
const day = (y, m, d) => { const t = new Date(Date.UTC(y, m, d)); return t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** Date du jour à La Réunion. */
export const today = (now = new Date()) => new Date(+now + 4 * 3_600_000).toISOString().slice(0, 10);

const MONTH = `(${MONTHS.join("|")})`;
const SPAN = new RegExp(`(?:\\b(\\d{1,2})(?:er)?(?:\\s+${MONTH})?\\s+(?:au|et)\\s+(?:\\w+\\s+)?)?\\b(\\d{1,2})(?:er)?\\s+${MONTH}\\b(?:\\s+(20\\d\\d))?`, "g");
const HOURS = /^[^.\d]{0,20}?(\d{1,2})\s?h\s?(\d{2})?(?:\s*(?:a|-|–)\s*(\d{1,2})\s?h\s?(\d{2})?)?/;

/**
 * Première date d'événement du texte : { start, end?, deadline? }, ou null.
 * Sans année écrite, c'est celle qui suit la publication. Une date d'avant la publication parle d'autre chose.
 */
export function findDate(text, published) {
  const clean = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  for (const m of clean.matchAll(SPAN)) {
    const [all, d1, m1, d2, m2, y] = m;
    const month = MONTHS.indexOf(m2);
    const years = y ? [+y] : [+published.slice(0, 4), +published.slice(0, 4) + 1];
    const end = years.map((year) => day(year, month, +d2)).find((d) => d && Date.parse(d) >= Date.parse(published) - 7 * DAY_MS);
    if (!end || Date.parse(end) > Date.parse(published) + 400 * DAY_MS) continue;
    if (d1) {
      const from = m1 ? MONTHS.indexOf(m1) : month;
      const start = day(+end.slice(0, 4) - (from > month ? 1 : 0), from, +d1);
      if (start && start < end) return { start, end };
    }
    const before = clean.slice(Math.max(0, m.index - 40), m.index);
    if (/(avant le|jusqu'?’?au|limite|cloture)[^.]*$/.test(before)) return { start: end, deadline: true };
    const h = HOURS.exec(clean.slice(m.index + all.length));
    if (!h || +h[1] > 23 || +(h[3] ?? 0) > 23) return { start: end };
    const at = (hour, min) => `${end}T${two(hour)}:${min ?? "00"}:00+04:00`;
    const start = at(h[1], h[2]), stop = h[3] ? at(h[3], h[4]) : start;
    return { start, end: stop >= start ? stop : start };
  }
  return null;
}

function place(text) {
  const found = [["Moufia", /moufia/i], ["Tampon", /tampon/i], ["Terre-Sainte", /terre[ -]sainte/i]].filter(([, re]) => re.test(text)).map(([name]) => name);
  return found.join(" · ");
}

function entry({ id, title, summary, text, url, published, isEvent, campus }) {
  const date = isEvent ? findDate(`${title}. ${text}`, published) : null;
  if (isEvent && !date) return null; // sans date sûre, mieux vaut ne rien annoncer
  return { id, type: date ? "event" : "news", title: cut(title, 110), summary: cut(summary || title, 220), campus: place(`${title} ${text}`) || campus, start: published, ...date, url };
}

export const fromUniversity = (posts, categories) => {
  const names = new Map(categories.map((c) => [c.id, plain(c.name)]));
  let news = 0;
  return posts.map((p) => {
    const isEvent = p.link.includes("/agenda/");
    const own = p.categories.map((c) => names.get(c));
    if (!isEvent && (!own.some((n) => NEWS.includes(n)) || own.includes("Avis de publicité") || ++news > MAX_NEWS)) return null;
    return entry({ id: `univ-${p.id}`, title: plain(p.title.rendered), summary: plain(p.excerpt.rendered).replace(/\s*(\[…\]|Lire la suite.*)$/, ""), text: plain(p.content.rendered),
      url: p.link, published: p.date.slice(0, 10), isEvent, campus: "Université" });
  }).filter(Boolean);
};

/** Le flux de l'IUT mélange tout : c'est un événement si le texte annonce une date. */
export const fromIut = (rss) => [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 30).map(([, item]) => {
  const tag = (name) => new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? "";
  const title = plain(tag("title")), text = plain(`${tag("description")} ${tag("content:encoded")}`), when = new Date(plain(tag("pubDate")));
  const url = URL.parse(plain(tag("link")), IUT);
  if (!title || Number.isNaN(+when) || !url) return null;
  url.protocol = "https:";
  const published = today(when);
  return entry({ id: `iut-${url.pathname.split("/").filter(Boolean).pop() ?? published}`.slice(0, 100), title, summary: plain(tag("description")), text, url: url.href, published,
    isEvent: !!findDate(`${title}. ${text}`, published), campus: "IUT" });
}).filter(Boolean);

/** Collectes de sang sur les campus. Jours qui se suivent, mêmes heures : une seule annonce. */
export const fromEfs = (answers) => answers.flatMap((a) => a.samplingLocationCollections ?? []).flatMap((place_) => {
  const where = `${place_.name} ${place_.convocationLabel} ${place_.fullAddress}`;
  // Le « Campus professionnel » est celui de la CCI, pas de l'université.
  if (!/\b(campus(?! professionnel)|universite|iut|faculte|esiroi)\b/i.test(where.normalize("NFD").replace(/\p{Diacritic}/gu, ""))) return [];
  const campus = place(where) || ({ 97490: "Moufia", 97430: "Tampon", 97410: "Terre-Sainte" })[place_.postCode] || "Campus";
  const groups = [];
  // Les jours suivants d'une même collecte sont rangés dans « children ».
  for (const c of place_.collections.flatMap((x) => [x, ...(x.children ?? [])]).filter((x) => x.isPublic && x.isPublishable).sort((a, b) => a.date.localeCompare(b.date))) {
    const date = c.date.slice(0, 10), from = c.morningStartTime ?? c.afternoonStartTime, to = c.afternoonEndTime ?? c.morningEndTime;
    if (!from || !to) continue;
    const last = groups.at(-1);
    if (last && last.from === from && last.to === to && Date.parse(date) - Date.parse(last.end) === DAY_MS) last.end = date;
    else groups.push({ start: date, end: date, from, to, link: c.urlBlood });
  }
  return groups.map((g) => ({
    id: `efs-${place_.groupCode}-${g.start}`, type: "event", title: "Don du sang", campus,
    summary: `Collecte de l'EFS de ${g.from.slice(0, 5).replace(":", "h")} à ${g.to.slice(0, 5).replace(":", "h")}. Lieu : ${cut(place_.convocationLabel.replace(/\s+/g, " "), 120)}. Rendez-vous conseillé.`,
    start: `${g.start}T${g.from}+04:00`, end: `${g.end}T${g.to}+04:00`, url: /^efs\.link\/\w+$/.test(g.link ?? "") ? `https://${g.link}` : "https://dondesang.efs.sante.fr/trouver-une-collecte",
  }));
});

/** Garde, sans doublon, ce qui est encore d'actualité. */
export function assemble(found, now = today()) {
  const ids = new Set();
  const items = found.filter((x) => !ids.has(x.id) && ids.add(x.id) && freshness(x.type, Date.parse((x.end ?? x.start).slice(0, 10)), Date.parse(now)));
  return { version: 1, campus: "Université de La Réunion", updatedAt: now, items };
}

// ---------- Réseau ----------

const AGENT = "Meridian-Campus (+https://github.com/zmze974/Meridian)";
const get = (url, options = {}) => new Promise((resolve, reject) => {
  const req = (url.startsWith("https:") ? https : http).get(url, { headers: { "User-Agent": AGENT }, timeout: 20_000, ...options }, (res) => {
    const chunks = [];
    res.on("data", (c) => chunks.push(c)).on("error", reject)
      .on("end", () => (res.statusCode === 200 ? resolve(Buffer.concat(chunks)) : reject(new Error(`${new URL(url).hostname} : réponse ${res.statusCode}`))));
  });
  req.on("timeout", () => req.destroy(new Error("trop lent"))).on("error", reject);
});

/**
 * Certains serveurs oublient leur certificat intermédiaire. On le prend à l'adresse qu'indique leur certificat, comme un navigateur.
 * La connexion reste vérifiée jusqu'à une racine connue de Node. Un certificat auto-signé deviendrait lui-même une racine : il est refusé.
 */
async function missingCertificates(host) {
  let info = await new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 20_000 }, () => { resolve(socket.getPeerCertificate().infoAccess); socket.destroy(); });
    socket.on("error", reject).on("timeout", () => socket.destroy(new Error("trop lent")));
  });
  const found = [];
  for (let i = 0; i < 3 && info?.["CA Issuers - URI"]; i++) {
    const cert = new X509Certificate(await get(info["CA Issuers - URI"][0]));
    if (cert.subject === cert.issuer || cert.verify(cert.publicKey)) break;
    found.push(cert.toString());
    info = cert.toLegacyObject().infoAccess;
  }
  return found;
}

async function read(url) {
  try { return (await get(url)).toString("utf8"); }
  catch (err) {
    if (err.code !== "UNABLE_TO_VERIFY_LEAF_SIGNATURE") throw err;
    return (await get(url, { ca: [...tls.rootCertificates, ...await missingCertificates(new URL(url).hostname)] })).toString("utf8");
  }
}
const readJson = async (url) => JSON.parse(await read(url));

const SOURCES = {
  univ: async () => fromUniversity(await readJson(`${UNIV}/posts?per_page=50&_fields=id,date,link,title,excerpt,content,categories`), await readJson(`${UNIV}/categories?per_page=100&_fields=id,name`)),
  iut: async () => fromIut(await read(IUT)),
  efs: async () => {
    const from = today(), to = today(new Date(Date.now() + 90 * DAY_MS));
    return fromEfs(await Promise.all(POSTCODES.map((p) => readJson(`${EFS}?PostCode=${p}&MinDate=${from}T00:00:00&MaxDate=${to}T00:00:00&Limit=100&UserLatitude=-21.1&UserLongitude=55.5`))));
  },
};

async function main(out) {
  let before = null;
  try { before = readCampus(await readJson(PUBLISHED)); } catch {}
  const found = [];
  for (const [name, load] of Object.entries(SOURCES)) {
    try {
      const items = await load();
      console.log(`${name} : ${items.length} élément(s)`);
      found.push(...items);
    } catch (err) {
      // Une panne ne vide rien : on garde ce qui était publié.
      const kept = before?.items.filter((x) => x.id.startsWith(`${name}-`)) ?? [];
      console.log(`::warning::Campus, source « ${name} » : ${err.message}. ${kept.length} élément(s) gardé(s).`);
      found.push(...kept);
    }
  }
  const data = assemble(found);
  if (readCampus(data)?.items.length !== data.items.length) throw new Error("Un élément ne respecte pas le format attendu.");
  writeFileSync(out, JSON.stringify(data, null, 1));
  for (const x of data.items) console.log(`${x.type === "event" ? "ÉVÉNEMENT" : "actualité"} ${x.start}${x.end ? ` → ${x.end}` : ""} ${x.title} (${x.campus})`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2]);
