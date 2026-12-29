// Données factices utilisées UNIQUEMENT quand l'app est ouverte dans un
// navigateur classique (sans Tauri), pour travailler sur l'UI rapidement.
// Mêmes commandes et mêmes événements que le backend Rust.

const KEYS = { settings: "mze-mock-settings", cache: "mze-mock-cache", homework: "mze-mock-homework", absences: "mze-mock-absences" };
const listeners = new Set();

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function at(weekOffset, dayOffset, h, m = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weekOffset * 7 + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

const MAIN_WEEK = [
  [0, 8, 0, 10, 0, "R1.01 Initiation au développement", "CM", "Amphi A", ["DUPONT Jean"]],
  [0, 10, 15, 12, 15, "R1.03 Architecture des ordinateurs", "TD", "Salle 204", ["G1-TD1", "MARTIN Claire"]],
  [1, 9, 0, 12, 0, "SAÉ 1.01 Implémentation d'un besoin", "TP", "Labo info 3", ["G1-TP1a"]],
  [1, 13, 30, 15, 30, "R3.10 Gestion d'un système de bases de données", "CM", "Amphi B", ["LEROY Paul"]],
  [2, 13, 30, 15, 30, "Anglais", "TD", "Salle 112", ["SMITH Anna"]],
  [3, 8, 0, 10, 0, "R1.06 Mathématiques discrètes", "CM", "Amphi B", ["BERNARD Luc"]],
  [3, 9, 0, 11, 0, "R1.10 Introduction à la gestion des systèmes d'information et des organisations", "TD", "Bâtiment Sciences et Technologies — Salle polyvalente 3.14 (rez-de-chaussée)", ["G1-TD1", "LONGUENOM-DEPARTEMENTAL Marie-Christine"]],
  [4, 14, 0, 17, 0, "R1.04 Systèmes d'exploitation", "TP", "Labo info 1", ["G1-TP1a", "PETIT Marc"]],
];
const FRIEND_WEEK = [
  [0, 9, 0, 11, 0, "Droit constitutionnel", "CM", "Amphi Lacaussade", ["RIVIÈRE Anne"]],
  [1, 14, 0, 16, 0, "Introduction à l'économie", "TD", "Salle D12", ["GR3"]],
  [2, 8, 30, 10, 30, "Histoire des institutions", "CM", "Amphi 1", []],
  [4, 10, 0, 12, 0, "Méthodologie", "TD", "Salle D05", ["GR3", "HOARAU Marc"]],
];

/** 12 semaines de cours, avec une journée type « aujourd'hui » pour l'agenda principal. */
function sampleCourses(id) {
  const friend = id !== "main" && !id.startsWith("main");
  const base = friend ? FRIEND_WEEK : MAIN_WEEK;
  const today = (new Date().getDay() + 6) % 7;
  const h = new Date().getHours();
  const list = [];
  for (let w = -1; w <= 10; w++) {
    for (const row of base) {
      if (w === 0 && !friend && row[0] === today) continue;
      list.push([w, ...row]);
    }
  }
  if (!friend) {
    if (h >= 3) list.push([0, today, Math.max(0, h - 3), 0, Math.max(1, h - 1), 0, "R1.06 Mathématiques discrètes", "CM", "Amphi B", ["BERNARD Luc"]]);
    list.push([0, today, Math.max(0, h - 1), 0, Math.min(23, h + 1), 0, "R1.01 Initiation au développement", "TD", "Salle 210", ["G1-TD1", "DUPONT Jean"]]);
    list.push([0, today, Math.min(22, h + 2), 0, Math.min(23, h + 3), 30, "Communication professionnelle", null, "Salle 015", []]);
  } else {
    list.push([0, today, Math.min(22, h + 1), 0, Math.min(23, h + 2), 30, "Introduction à l'économie", "CM", "Amphi 2", []]);
  }
  return list.map(([w, d, sh, sm, eh, em, subject, courseType, location, details], i) => ({
    uid: `${id}-${i}`, subject, courseType, location, details,
    start: at(w, d, sh, sm), end: at(w, d, eh, em), allDay: false, floating: false,
    // Séance mal placée dans l'agenda : horaires réels dans la description.
    slots: subject.startsWith("SAÉ") ? [[600, 710], [800, 855]] : [],
  }));
}

function emit(payload) {
  for (const cb of listeners) cb({ event: "sync-progress", payload });
}

export async function mockListen(event, cb) {
  if (event === "sync-progress") listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function mockInvoke(cmd, args = {}) {
  await sleep(120);
  const settings = read(KEYS.settings, { calendars: [], theme: "dark", hidePast: false, showWeekend: false, lowData: false, crashReports: true, animations: null, fixTimes: false, timezone: "local", mobileTabs: ["homework", "campus"] });
  // Ancien format de l'aperçu (un seul lien)
  if (settings.icsUrl && !settings.calendars?.length) {
    settings.calendars = [{ id: "main", name: "Mon emploi du temps", color: "#0A84FF", url: settings.icsUrl, visible: true }];
    delete settings.icsUrl;
  }
  switch (cmd) {
    case "load_settings": return settings;
    case "save_settings": write(KEYS.settings, args.settings); return args.settings;
    case "load_cached_schedule": return read(KEYS.cache, { calendars: {} });
    case "sync_calendar": {
      const { id, url = "" } = args;
      emit({ id, step: "connect", received: 0 });
      await sleep(350);
      if (!/^(https?|webcal):\/\//i.test(url.trim())) throw "Lien invalide : ce n'est pas une adresse web.";
      if (window.__mockOffline) throw "Serveur inaccessible : vérifiez votre connexion internet.\nDétail technique : simulation";
      if (/fail|erreur/i.test(url)) throw "Lien introuvable (404) : vérifiez l'URL ou régénérez-la.";
      const total = 480_000;
      for (let r = 0; r <= total; r += 96_000) { emit({ id, step: "download", received: r, total }); await sleep(180); }
      emit({ id, step: "parse", received: 0 });
      await sleep(250);
      emit({ id, step: "save", received: 0 });
      await sleep(150);
      const entry = { fetchedAt: new Date().toISOString(), sourceUrl: url, courses: sampleCourses(id) };
      const cache = read(KEYS.cache, { calendars: {} });
      cache.calendars[id] = entry;
      write(KEYS.cache, cache);
      return entry;
    }
    case "restore_cache": {
      const cache = read(KEYS.cache, { calendars: {} });
      Object.assign(cache.calendars, args.entries);
      write(KEYS.cache, cache);
      return null;
    }
    case "import_ics": throw "Import indisponible dans la démonstration.";
    case "crash_reports_available": return true;
    case "take_crash": return null;
    case "send_report": (window.__reports ??= []).push(args.event); return null;
    case "open_link": window.open(args.url, "_blank", "noopener"); return null;
    case "export_ics": window.__lastExport = args.content; return true;
    case "export_backup": window.__lastBackup = args.content; return true;
    case "plugin:deep-link|get_current": return window.__mockLinks ?? null;
    case "load_homework": return read(KEYS.homework, []);
    case "save_homework": write(KEYS.homework, args.items); return null;
    case "load_absences": return read(KEYS.absences, []);
    case "save_absences": write(KEYS.absences, args.items); return null;
    case "reset_data": for (const k of Object.values(KEYS)) localStorage.removeItem(k); return null;
    default: throw `Commande inconnue : ${cmd}`;
  }
}
