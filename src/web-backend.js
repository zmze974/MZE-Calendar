// Version web (PWA) : mêmes commandes que le backend Rust, sans serveur.
// Les données sont dans IndexedDB, sur l'appareil.

import { parseCalendar, localIso } from "./ics-parser.js";
import { SENTRY_DSN } from "./config.js";
import { mergeList, mergeSettings } from "./merge.js";
import { beforeSend, envelope, parseDsn } from "./diagnostics.js";
import { OPTIONAL_TABS, cleanPeriod, cleanPeriodHours, isFileUrl, WEB_BLOCKED } from "./transfer.js";

// GitHub Pages partage le même stockage entre tous les sites d'un compte : nom explicite.
// Nom d'origine : le changer ferait perdre les données déjà enregistrées.
const DB_NAME = "mze-calendar";
const STORE = "data";
const TIMEOUT_MS = 20_000; // silence maximal du serveur
const TOTAL_TIMEOUT_MS = 180_000; // un réseau lent mais qui avance peut finir
const MAX_ICS_BYTES = 20 * 1024 * 1024;
const listeners = new Set();
const emit = (payload) => { for (const cb of listeners) cb({ event: "sync-progress", payload }); };

// Prévient les autres onglets qu'il faut relire les données.
const channel = globalThis.BroadcastChannel ? new BroadcastChannel(`${DB_NAME}-data`) : null;
const changed = () => channel?.postMessage("changed");

// Un navigateur peut couper la connexion au stockage (iPhone, au retour d'une autre application)
// sans jamais répondre ensuite : toute attente est limitée, puis tentée une fois sur une connexion neuve.
const STORAGE_TIMEOUT_MS = 8000;
const LOST = Symbol("connexion au stockage perdue");

let opening = null;
function database() {
  opening ??= new Promise((resolve, reject) => {
    const forget = () => { opening = null; };
    const timer = setTimeout(() => { forget(); reject(LOST); }, STORAGE_TIMEOUT_MS);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { clearTimeout(timer); req.result.onclose = forget; resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); forget(); reject("Stockage indisponible : quitte la navigation privée puis réessaie."); };
  });
  return opening;
}

async function attempt(mode, work) {
  const db = await database();
  const drop = () => { opening = null; try { db.close(); } catch {} };
  let tx;
  try { tx = db.transaction(STORE, mode); } catch { drop(); throw LOST; } // connexion déjà fermée
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(LOST);
      try { tx.abort(); } catch {} // rien ne doit s'écrire après coup
      drop();
    }, STORAGE_TIMEOUT_MS);
    const fail = () => { clearTimeout(timer); reject(tx.error?.name === "QuotaExceededError" ? "Espace de stockage plein sur cet appareil." : "Enregistrement impossible sur cet appareil."); };
    tx.oncomplete = () => { clearTimeout(timer); resolve(req?.result); };
    tx.onabort = tx.onerror = fail;
    let req;
    try { req = work(tx.objectStore(STORE)); } catch { try { tx.abort(); } catch {} fail(); }
  });
}

/** Une transaction : ce que `work` demande est écrit en entier, ou pas du tout. `work` peut être rejoué. */
async function transaction(mode, work) {
  for (let last = false; ; last = true) {
    try { return await attempt(mode, work); }
    catch (err) {
      if (err !== LOST) throw err;
      if (last) throw "Le stockage de cet appareil ne répond pas : ferme l'application, rouvre-la, puis réessaie.";
    }
  }
}
const read = async (key, fallback) => (await transaction("readonly", (s) => s.get(key))) ?? fallback;
/** Enregistre `mine`, fusionné avec ce qu'un autre onglet a pu écrire depuis `base`. Retourne le résultat. */
async function save(key, mine, base, merge) {
  let out = mine;
  await transaction("readwrite", (s) => {
    const req = s.get(key);
    req.onsuccess = () => {
      out = base && req.result ? merge(base, mine, req.result) : mine;
      s.put(out, key);
    };
  });
  changed();
  return out;
}
/** Relit, modifie et réécrit le cache d'un bloc, même si deux onglets sont ouverts. */
const updateCache = (change) => transaction("readwrite", (s) => {
  const req = s.get("cache");
  req.onsuccess = () => { const cache = req.result ?? { calendars: {} }; change(cache.calendars); s.put(cache, "cache"); };
});

const DEFAULTS = { calendars: [], theme: "dark", hidePast: false, showWeekend: false, lowData: false, fixTimes: false,
  timezone: "local", mobileTabs: ["homework", "campus"], animations: null, crashReports: true, autoBackup: true, periodHours: {}, customPeriod: null };

export function normalizeUrl(raw) {
  if (isFileUrl(raw)) return raw;
  let url;
  try { url = new URL(String(raw).trim().replace(/^webcal:/i, "https:")); }
  catch { throw "Lien invalide : ce n'est pas une adresse web."; }
  if (!/^https?:$/.test(url.protocol)) throw "Lien invalide : l'adresse doit commencer par https://";
  return url.href;
}

/** Mêmes règles que `Settings::sanitize` en Rust. */
function sanitize(s) {
  return {
    calendars: s.calendars.map((c) => {
      if (!String(c.id ?? "").trim()) throw "Agenda sans identifiant.";
      return { id: c.id, name: String(c.name), url: normalizeUrl(c.url), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "#0A84FF", visible: c.visible !== false };
    }),
    theme: s.theme === "light" ? "light" : "dark",
    timezone: s.timezone === "reunion" ? "reunion" : "local",
    hidePast: !!s.hidePast, showWeekend: !!s.showWeekend, lowData: !!s.lowData, fixTimes: !!s.fixTimes, crashReports: s.crashReports !== false, autoBackup: s.autoBackup !== false,
    mobileTabs: OPTIONAL_TABS.filter((t) => s.mobileTabs?.includes(t)).slice(0, 2),
    periodHours: cleanPeriodHours(s.periodHours), customPeriod: cleanPeriod(s.customPeriod),
    animations: typeof s.animations === "boolean" ? s.animations : null,
  };
}

/** UTF-8, sinon Latin-1 pour les vieux serveurs. */
function decode(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("latin1").decode(bytes); }
}

async function download(id, url) {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  const totalTimer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: abort.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!response.ok) {
      const code = response.status;
      throw code === 401 || code === 403 ? `Accès refusé (${code}) : le lien a peut-être expiré.`
        : code === 404 ? "Lien introuvable (404) : vérifie l'adresse ou régénère-la."
        : code >= 500 ? `Serveur de l'établissement indisponible (${code}).` : `Réponse inattendue du serveur (${code}).`;
    }
    const total = Number(response.headers.get("content-length")) || null;
    const chunks = [];
    let received = 0;
    for (const reader = response.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      chunks.push(value);
      received += value.length;
      if (received > MAX_ICS_BYTES) { abort.abort(); throw "Calendrier trop volumineux."; }
      emit({ id, step: "download", received, total });
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
  } catch (err) {
    if (typeof err === "string") throw err;
    if (abort.signal.aborted) throw "Serveur trop lent : pas de réponse après 20 secondes.";
    // Le navigateur ne dit pas si c'est un blocage du serveur (CORS) ou le réseau.
    throw navigator.onLine ? WEB_BLOCKED : "Pas de connexion internet.";
  } finally { clearTimeout(timer); clearTimeout(totalTimer); }
}

async function store(id, sourceUrl, bytes) {
  if (bytes.byteLength > MAX_ICS_BYTES) throw "Calendrier trop volumineux.";
  const step = (name) => { if (!isFileUrl(sourceUrl)) emit({ id, step: name }); };
  step("parse");
  let courses;
  try { courses = parseCalendar(decode(bytes)); }
  catch { throw isFileUrl(sourceUrl) ? "Ce fichier n'est pas un calendrier .ics." : "Lien invalide : cette adresse ne renvoie pas un calendrier .ics."; }
  if (!courses.length) throw "Aucun cours trouvé dans ce calendrier.";
  step("save");
  const entry = { fetchedAt: localIso(new Date()), sourceUrl, courses };
  await updateCache((calendars) => { calendars[id] = entry; });
  changed();
  navigator.storage?.persist?.().catch(() => {}); // demande au navigateur de ne pas purger les données
  return entry;
}

/** iPhone : feuille de partage (« Enregistrer dans Fichiers »). Ailleurs : téléchargement. */
async function saveFile(name, type, content) {
  const file = new File([content], name, { type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (err) { if (err.name === "AbortError") return false; }
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}

const commands = {
  load_settings: async () => ({ ...DEFAULTS, ...(await read("settings", {})) }),
  save_settings: async ({ settings, base }) => {
    const clean = await save("settings", sanitize(settings), base, mergeSettings);
    await updateCache((calendars) => { for (const id of Object.keys(calendars)) if (!clean.calendars.some((c) => c.id === id)) delete calendars[id]; });
    return clean;
  },
  load_cached_schedule: () => read("cache", { calendars: {} }),
  sync_calendar: async ({ id, url }) => {
    if (isFileUrl(url)) throw "Cet agenda vient d'un fichier : importe-le de nouveau pour le mettre à jour.";
    emit({ id, step: "connect" });
    const target = normalizeUrl(url);
    return store(id, target, await download(id, target));
  },
  import_ics: ({ id, url, bytes }) => store(id, url, bytes),
  /** Cours venus d'une sauvegarde, déjà vérifiés par `readBackup`. */
  restore_cache: async ({ entries }) => { await updateCache((calendars) => Object.assign(calendars, entries)); changed(); },
  load_homework: () => read("homework", []),
  save_homework: ({ items, base }) => save("homework", items, base, mergeList),
  load_absences: () => read("absences", []),
  save_absences: ({ items, base }) => save("absences", items, base, mergeList),
  export_ics: ({ content }) => saveFile("meridian.ics", "text/calendar", content),
  export_backup: ({ content }) => saveFile(`meridian-${localIso(new Date()).slice(0, 10)}.json`, "application/json", content),
  open_link: async ({ url }) => {
    if (!/^https?:\/\//i.test(url)) throw "lien non autorisé";
    window.open(url, "_blank", "noopener,noreferrer");
  },
  crash_reports_available: async () => parseDsn(SENTRY_DSN) !== null,
  take_crash: async () => null,
  send_report: async ({ event }) => {
    const target = parseDsn(SENTRY_DSN);
    if (!target || !beforeSend(event) || !(await commands.load_settings()).crashReports) return;
    await fetch(target.url, { method: "POST", body: envelope(event), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true });
  },
  reset_data: async () => { await transaction("readwrite", (s) => { s.clear(); }); changed(); },
};

export async function webInvoke(cmd, args = {}) {
  if (!Object.hasOwn(commands, cmd)) throw `Commande inconnue : ${cmd}`;
  return commands[cmd](args);
}

export async function webListen(event, cb) {
  if (event === "sync-progress") listeners.add(cb);
  if (event === "data-changed") channel?.addEventListener("message", () => cb());
  return () => listeners.delete(cb);
}
