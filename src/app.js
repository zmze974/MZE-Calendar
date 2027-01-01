// Meridian — frontend (JS pur, aucune étape de build).
import { createAutoBackup } from "./auto-backup.js";
import { createBack, watchHistory } from "./back.js";
import { install, invoke, isIos, isNative, isStandalone, isWeb, listen } from "./platform.js";
import { setHtml } from "./dom.js";
import { freshness, readCampus } from "./campus.js";
import { MAX_REPORTS, beforeSend, makeEvent, reportText, systemName } from "./diagnostics.js";
import { buildIcs, lastDay } from "./ics-export.js";
import { MAX_MANUAL_HOURS, STATUS, currentSemester, semesters, bySubject, courseHours, durationMs, filterRecords, findRecord, isAbsence, isManual, manualRecord, parseHours, quotas, setRecord, totals } from "./absences.js";
import { isoDay, parseDay, parseQuick } from "./quick-add.js";
import { UNDO_MS, takeOut } from "./undo.js";
import { storeBackup } from "./backup-import.js";
import { WEB_BLOCKED, FILE_URL, LINK_PREFIX, MAX_BACKUP_BYTES, MAX_CODE, MAX_QR_CHARS, MAX_SHARED, MAX_PERIOD_HOURS, validPeriodHours, decodeHomework, encodeHomework, isFileUrl, makeBackup, mergeBackup, readBackup } from "./transfer.js";
import qrcode from "./vendor/qrcode.js";
import { buildCourses, followDay, now as nowWall, setZone, toInstant, wall } from "./schedule-time.js";

const VERSION = "1.0.2"; // vérifié par tests/version.test.mjs
const CAMPUS_URL = "https://zmze974.github.io/Meridian/campus-live.json";
const ISSUES_URL = "https://github.com/zmze974/Meridian/issues/new";
const PRIVACY_URL = "https://zmze974.github.io/Meridian/privacy.html";
const DAY_MS = 86_400_000;
const STALE_MS = 30 * 60_000;            // rafraîchissement auto normal
const STALE_LOW_DATA_MS = 3 * 3_600_000; // mode bas débit
const STALE_CELLULAR_MS = 24 * 3_600_000; // mode bas débit sur données mobiles
const RETRY_MS = 5 * 60_000;             // délai minimal après un échec
const SEARCH_DAYS = 90;
// Clés « mze-… » : nom d'origine, gardé pour ne pas perdre les préférences déjà enregistrées.
const RECENT_KEY = "mze-recent-searches";
const RECENT_MAX = 5;
const VIEW_KEY = "mze-schedule-view";
const DESKTOP = matchMedia("(min-width: 900px)"); // même seuil que styles.css
const LONG_PRESS_MS = 550;

const CAL_COLORS = [
  ["#0A84FF", "Bleu"], ["#FF453A", "Rouge"], ["#30D158", "Vert"], ["#FF9F0A", "Orange"],
  ["#BF5AF2", "Violet"], ["#FF375F", "Rose"], ["#64D2FF", "Cyan"], ["#FFD60A", "Jaune"],
];

const OLD_DATA_MS = 12 * 3_600_000;      // au-delà : « données anciennes »
const MOTION_KEY = "mze-motion";
const SYSTEM_REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
/** Vrai si les animations sont coupées, par le système ou dans les réglages (classe posée par applyMotion). */
const reducedMotion = () => document.documentElement.classList.contains("no-motion");
/** Applique un changement d'affichage en fondu, ou directement si les animations sont coupées. */
function crossfade(fn) {
  if (reducedMotion() || !document.startViewTransition) { fn(); return; }
  // `ready` est rejetée quand un nouveau fondu remplace celui-ci : sans conséquence.
  document.startViewTransition(() => { fn(); }).ready.catch(() => {});
}
const $ = (id) => document.getElementById(id);
const els = Object.fromEntries([
  "splash", "recovery", "recoveryText", "recoveryDetail", "recoveryRetry", "recoverySkip", "receiveScan", "onboarding", "onboardingForm", "onboardingUrl", "onboardingError", "onboardingSubmit", "helpBtn", "help",
  "app", "viewSchedule", "viewHomework", "viewAbsences", "viewCampus", "viewSettings", "campusName", "campusTitle", "campusView", "settingsTitle",
 "monthLabel", "dayTitle", "weekDays", "syncStatus", "todayBtn", "webNotice",
  "refreshBtn", "prevWeek", "nextWeek", "dayView", "ptr", "searchInput", "searchCancel", "searchPanel",
  "hwView", "hwCount", "hwTitle", "hwBadge",
  "mirrorTabs", "absAddBtn", "absQuotas", "absSheet", "absForm", "absDay", "absCourses", "absCoursesHint", "absCourseList", "absFree", "absHours", "absFreeSubject", "absSubjects", "absJustified", "absError", "absSave",
  "absAllDay", "hoursSheet", "hoursTitle", "periodFields", "periodFrom", "periodTo", "scanSheet", "scanVideo", "scanStatus", "qrFile", "adeTuto", "hoursInfo", "hoursForm", "hoursInput", "hoursError", "hoursAuto",
  "absTitle", "absCount", "absSummary", "absHistory", "absFilter", "absSubject", "absPeriod",
  "absGroup", "absReasonRow", "absReason", "absClear",
  "quickForm", "quickInput", "quickPreview", "quickSubject", "quickDay", "quickText", "quickWhen", "hwShareAll", "hwImportBtn", "hwShareRow", "hwSelectBar", "hwSelectAll", "hwSelectCancel", "hwSelectShare", "courseHw",
  "shareSheet", "shareInfo", "shareQr", "shareQrHint", "shareCode", "shareCopy", "shareSend",
  "receiveSheet", "receiveForm", "receiveCode", "receiveError", "receiveList", "receiveAdd",
  "backupExport", "backupFile", "backupSheet", "backupInfo", "backupStats", "backupPrefs", "backupConfirm",
  "onboardingDownload", "calDownload", "calFile", "icsFile", "autoBackupRow", "optAutoBackup", "autoBackupInfo", "installSheet", "installTitle", "installWhere", "installBanner", "installClose", "privacyLink", "crashRow", "networkInfo", "optCrashReports", "copyDiagnostic", "reportIssue",
  "optExportCampus", "optAnimations", "animationsHint", "sideStatus", "syncState", "calList", "addCalBtn", "optHidePast", "optFixTimes", "optShowWeekend", "optLowData", "lastSync", "resetBtn",
  "calEditor", "calEditorTitle", "calForm", "calName", "calUrl", "calColors", "calError", "calSave", "calDelete",
  "courseSheet", "courseTitle", "courseInfo", "copyCourse", "shareCourse", "courseHwList", "hwForm", "hwText", "hwDue",
  "confirmDialog", "confirmTitle", "confirmText", "confirmOk",
  "syncProgress", "syncBar", "syncLabel", "toast", "announcer",
].map((id) => [id, $(id)]));

const state = {
  settings: { calendars: [], theme: "dark", hidePast: false, showWeekend: false, lowData: false, animations: null, fixTimes: false, timezone: "local", mobileTabs: ["homework", "campus"], periodHours: {}, customPeriod: null, autoBackup: true },
  offline: !navigator.onLine,
  cache: { calendars: {} },
  courses: [],          // cours des agendas visibles, triés
  byDay: new Map(),
  byKey: new Map(),
  homework: [],
  absences: [],         // présences et absences marquées
  selected: startOfDay(nowWall()),
  tab: "schedule",
  mode: "week",         // emploi du temps sur grand écran : "week" | "day"
  campus: { items: [] },
  campusFilter: "event",
  syncing: false,
  errors: new Map(),    // id d'agenda → message
  lastAttempt: 0,
  sheetCourse: null,
  picking: null,        // identifiants cochés pendant un partage groupé (null = liste normale)
  editing: null,        // agenda en cours de modification (null = nouveau)
};

// ---------------------------------------------------------------------------
// Dates & textes
// ---------------------------------------------------------------------------

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function startOfWeek(d) { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); }
function dayKey(d) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function sameDay(a, b) { return dayKey(a) === dayKey(b); }

const fmtTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const fmtMonthShort = new Intl.DateTimeFormat("fr-FR", { month: "short" });
const fmtDow = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const fmtTitle = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const fmtMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const fmtMonthName = new Intl.DateTimeFormat("fr-FR", { month: "long" });
const fmtShortDate = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });
const fmtBackup = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const fmtLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const fmtPercent = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const fmtDay = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });

function fmtSync(date) {
  if (!date) return "—";
  date = wall(date);
  return sameDay(date, nowWall()) ? fmtTime.format(date) : `${fmtShortDate.format(date)} ${fmtTime.format(date)}`;
}

function fmtDuration(ms) {
  if (ms < 60000) return "moins d'1 min";
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
}

/** « aujourd'hui à 14:00 », « demain à 08:00 », « lun. 12 janv. à 10:15 » */
function fmtWhen(d) {
  const today = startOfDay(nowWall());
  const prefix = sameDay(d, today) ? "aujourd'hui" : sameDay(d, addDays(today, 1)) ? "demain" : fmtDay.format(d);
  return `${prefix} à ${fmtTime.format(d)}`;
}

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Minuscules sans accents, pour la recherche et la comparaison des matières. */
const norm = (s) => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const subjectKey = (s) => norm(s).replace(/\b(cm|td|tp|ds)\d*\b/g, "").replace(/[^\p{L}\p{N}]/gu, "");
const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ---------------------------------------------------------------------------
// Couleurs déterministes par matière
// ---------------------------------------------------------------------------

const PALETTE = ["#0A84FF", "#30D158", "#FF9F0A", "#FF375F", "#BF5AF2", "#64D2FF",
                 "#FFB340", "#5E5CE6", "#FF6961", "#40C8E0", "#AC8E68", "#34C759"];

function subjectColor(subject) {
  // Normalise : « R1.01 Algo - TD » et « R1.01 Algo - CM » gardent la même couleur.
  const key = subject.toLowerCase().replace(/\b(cm|td|tp|ds)\d*\b/g, "").replace(/[^\p{L}\p{N}]/gu, "");
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return PALETTE[(h >>> 0) % PALETTE.length];
}

// ---------------------------------------------------------------------------
// Données
// ---------------------------------------------------------------------------

const visibleCals = () => state.settings.calendars.filter((c) => c.visible);
const multi = () => visibleCals().length > 1;
const cacheOf = (id) => state.cache.calendars?.[id];
const hasCachedData = () => visibleCals().some((c) => cacheOf(c.id));
/** Couleur d'un cours : celle de l'agenda s'il y en a plusieurs, sinon celle de la matière. */
const courseColor = (c) => (multi() ? c.cal.color : subjectColor(c.subject));

let searchIndex = null;
let dueMemo = new Map();

let courseMemo = new Map();
/** Cours d'un agenda (même masqué), au fuseau et aux horaires choisis dans les réglages. */
function coursesOf(cal) {
  if (!courseMemo.has(cal.id)) {
    courseMemo.set(cal.id, buildCourses(cal, cacheOf(cal.id)?.courses ?? [], { fixTimes: state.settings.fixTimes }));
  }
  return courseMemo.get(cal.id);
}

function rebuild() {
  setZone(state.settings.timezone);
  courseMemo = new Map();
  const list = visibleCals().flatMap(coursesOf);
  list.sort((a, b) => a.s - b.s || a.e - b.e);
  state.courses = list;
  state.byDay = new Map();
  state.byKey = new Map();
  for (const c of list) {
    const k = dayKey(c.s);
    if (!state.byDay.has(k)) state.byDay.set(k, []);
    state.byDay.get(k).push(c);
    state.byKey.set(c.key, c);
  }
  searchIndex = null;
  dueMemo = new Map();
}

/** Agenda dont les cours viennent d'un fichier .ics, même s'il a aussi un lien : rien à télécharger tout seul. */
const fromFile = (cal) => isFileUrl(cal.url) || isFileUrl(cacheOf(cal.id)?.sourceUrl);
/** Version web : l'établissement refuse la lecture du lien. */
const isBlocked = (cal) => isWeb && state.errors.get(cal.id) === WEB_BLOCKED;

/** Date de la plus ancienne synchronisation parmi les agendas visibles. */
function oldestFetch() {
  let oldest = null;
  for (const cal of visibleCals()) {
    const at = cacheOf(cal.id)?.fetchedAt;
    if (at && (!oldest || new Date(at) < oldest)) oldest = new Date(at);
  }
  return oldest;
}

// ---------------------------------------------------------------------------
// Synchronisation (+ barre de progression)
// ---------------------------------------------------------------------------

const onCellular = () => {
  const c = navigator.connection;
  return !!c && (c.type === "cellular" || c.saveData === true);
};

function staleLimit() {
  if (!state.settings.lowData) return STALE_MS;
  return onCellular() ? STALE_CELLULAR_MS : STALE_LOW_DATA_MS;
}

function shouldAutoRefresh() {
  if (state.syncing || Date.now() - state.lastAttempt < RETRY_MS) return false;
  const limit = staleLimit();
  return visibleCals().some((cal) => {
    if (fromFile(cal)) return false;
    const at = cacheOf(cal.id)?.fetchedAt;
    return !at || Date.now() - new Date(at) > limit;
  });
}

const progress = (() => {
  const STEPS = {
    connect: ["Connexion…", 0.06],
    download: ["Téléchargement…", 0.15],
    parse: ["Analyse des cours…", 0.84],
    save: ["Mise à jour du cache…", 0.93],
  };
  let n = 1, index = 0, name = "", hideTimer = 0, silent = false;

  function set(fraction, label) {
    const total = Math.min(0.97, (index + fraction) / n);
    els.syncBar.style.transform = `scaleX(${total.toFixed(3)})`;
    els.syncProgress.setAttribute("aria-valuenow", Math.round(total * 100));
    if (label) {
      const text = n > 1 ? `${label} ${name} (${index + 1}/${n})` : label;
      els.syncLabel.textContent = silent ? "" : text;
      els.syncProgress.setAttribute("aria-valuetext", text);
    }
  }

  return {
    /** `quiet` : la barre seule, sans texte (un autre message est déjà affiché). */
    start(count, quiet = false) {
      clearTimeout(hideTimer);
      silent = quiet;
      n = Math.max(1, count); index = 0;
      els.syncProgress.className = "sync-progress";
      els.syncProgress.hidden = false;
      els.syncBar.style.transition = "none";
      els.syncBar.style.transform = "scaleX(0)";
      void els.syncBar.offsetWidth; // repart de zéro sans animation
      els.syncBar.style.transition = "";
    },
    begin(i, cal) { index = i; name = cal.name; set(0.02, STEPS.connect[0]); },
    step({ step, received = 0, total = null }) {
      const s = STEPS[step];
      if (!s) return;
      let f = s[1];
      if (step === "download" && received > 0) {
        // Total connu : progression réelle ; sinon progression qui ralentit (jamais bloquée).
        f = total ? 0.15 + 0.65 * Math.min(1, received / total) : 0.15 + 0.6 * (1 - Math.exp(-received / 400_000));
      }
      const kb = received > 0 && step === "download" ? ` ${Math.round(received / 1024)} Ko` : "";
      set(f, s[0].replace("…", `${kb}…`));
    },
    finish(failed) {
      // Fin de barre accélérée (ease-in), puis fondu.
      els.syncProgress.classList.add(failed ? "failed" : "done");
      els.syncBar.style.transform = "scaleX(1)";
      els.syncProgress.setAttribute("aria-valuenow", 100);
      els.syncLabel.textContent = silent ? "" : failed ? "Échec de la synchronisation" : "Terminé";
      hideTimer = setTimeout(() => {
        els.syncProgress.classList.add("leaving");
        hideTimer = setTimeout(() => { els.syncProgress.hidden = true; }, reducedMotion() ? 0 : 300);
      }, failed ? 900 : 350);
    },
  };
})();

/** Synchronise les agendas donnés, un par un. Retourne la liste des échecs. */
async function syncCalendars(cals, { quiet = false } = {}) {
  state.syncing = true;
  state.lastAttempt = Date.now();
  progress.start(cals.length, quiet);
  renderStatus();
  if (!hasCachedData()) renderDay(); // squelettes
  const failures = [];
  for (const [i, cal] of cals.entries()) {
    progress.begin(i, cal);
    try {
      state.cache.calendars[cal.id] = await invoke("sync_calendar", { id: cal.id, url: cal.url });
      state.errors.delete(cal.id);
      state.offline = false; // un téléchargement réussi prouve que le réseau marche
    } catch (err) {
      // Règle d'or : le cache de cet agenda reste intact côté Rust.
      state.errors.set(cal.id, String(err));
      failures.push([cal, String(err)]);
    }
  }
  state.syncing = false;
  progress.finish(failures.length === cals.length);
  return failures;
}

/** `quiet` : aucun message, l'échec se lit dans l'état, le bandeau ou l'écran vide. */
async function refresh({ manual = false, quiet = false } = {}) {
  if (state.syncing) return;
  // En mode bas débit, on ne télécharge que les agendas affichés.
  const wanted = state.settings.lowData ? visibleCals() : state.settings.calendars;
  const cals = wanted.filter((c) => (manual ? !isFileUrl(c.url) : !fromFile(c)));
  if (!cals.length) {
    if (manual && wanted.length) toast("Agenda importé depuis un fichier : pour le mettre à jour, modifie-le dans Réglages et importe le nouveau fichier.");
    return;
  }
  const failures = await syncCalendars(cals, { quiet });
  if (failures.length < cals.length) autoBackup.schedule(); // la sauvegarde contient aussi les cours
  rebuild();
  render();
  if (failures.length) {
    const [cal, reason] = failures[0];
    const err = reason === WEB_BLOCKED && cacheOf(cal.id) ? "Ton établissement bloque la mise à jour sur le web. Tes derniers cours restent affichés." : reason;
    if (manual) toast(cals.length > 1 ? `${cal.name} : ${err}` : err);
    else if (!quiet) announce("Synchronisation impossible, emploi du temps hors ligne affiché.");
  } else if (manual) {
    toast("Emploi du temps à jour");
  }
}

// ---------------------------------------------------------------------------
// Rendu : emploi du temps
// ---------------------------------------------------------------------------

const ICON_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const ICON_USER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICON_CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const ICON_EMPTY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4"/></svg>';
const ICON_SHARE = els.hwShareAll.querySelector("svg").outerHTML;
const ICON_ABSENT = document.querySelector('.tab[data-tab="absences"] svg').outerHTML;
const ICON_HW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>';
const ICON_TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/></svg>';
const ICON_EDIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>';

function visibleDays(monday) {
  if (state.settings.showWeekend) return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
  for (const i of [5, 6]) {
    const d = addDays(monday, i);
    if (state.byDay.has(dayKey(d)) || sameDay(d, state.selected)) days.push(d);
  }
  return days;
}

function renderWeek() {
  const today = nowWall();
  setHtml(els.weekDays, visibleDays(startOfWeek(state.selected)).map((d) => {
    const selected = sameDay(d, state.selected);
    const isToday = sameDay(d, today);
    const count = state.byDay.get(dayKey(d))?.length ?? 0;
    const cls = ["day-btn", selected && "selected", isToday && "today"].filter(Boolean).join(" ");
    return `<button type="button" class="${cls}" data-day="${d.getTime()}" aria-pressed="${selected}"${isToday ? ' aria-current="date"' : ""}
              aria-label="${esc(`${fmtTitle.format(d)}, ${count ? `${count} cours` : "aucun cours"}`)}">
              <span class="dow" aria-hidden="true">${esc(fmtDow.format(d).replace(".", ""))}</span>
              <span class="num" aria-hidden="true">${d.getDate()}</span>
              <span class="dot${count ? "" : " empty"}" aria-hidden="true"></span>
            </button>`;
  }).join(""));
  els.monthLabel.textContent = fmtMonth.format(state.selected);
  els.dayTitle.textContent = sameDay(state.selected, today) ? "Aujourd'hui" : fmtTitle.format(state.selected);
  els.todayBtn.hidden = sameDay(state.selected, today);
  els.viewSchedule.classList.toggle("week-mode", weekMode());
  if (weekMode()) {
    const monday = startOfWeek(state.selected);
    els.dayTitle.textContent = weekRange(visibleDays(monday));
    els.todayBtn.hidden = sameDay(monday, startOfWeek(today));
  }
}

/** Vue semaine en grille : seulement sur grand écran. */
const weekMode = () => DESKTOP.matches && state.mode === "week";

function weekRange(days) {
  const a = days[0], b = days.at(-1);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${fmtMonthName.format(b)}`
    : `${a.getDate()} ${fmtMonthName.format(a)} – ${b.getDate()} ${fmtMonthName.format(b)}`;
}

/** Devoirs non faits rattachés à un cours (par sa clé). */
function homeworkByCourse() {
  const map = new Map();
  for (const h of state.homework) {
    if (h.done) continue;
    const due = dueCourse(h);
    if (due) map.set(due.key, (map.get(due.key) ?? 0) + 1);
  }
  return map;
}

function courseLabel(c, now, hwCount) {
  const parts = [c.allDay ? "Toute la journée" : `De ${fmtTime.format(c.s)} à ${fmtTime.format(c.e)}`, c.subject];
  if (c.courseType) parts.push(c.courseType);
  if (c.location) parts.push(`salle ${c.location}`);
  if (c.details?.length) parts.push(c.details.join(", "));
  if (multi()) parts.push(`agenda ${c.cal.name}`);
  if (now >= c.s && now < c.e) parts.push(`en cours, fin dans ${fmtDuration(c.e - now)}`);
  else if (now >= c.e) parts.push("terminé");
  if (c.corrected) parts.push("horaire corrigé");
  const mark = absenceOf(c);
  if (mark) parts.push(STATUS[mark.status]);
  if (hwCount) parts.push(plural(hwCount, "devoir"));
  return parts.join(", ");
}

function courseCard(c, now, overlapping, hwCount) {
  const isNow = now >= c.s && now < c.e;
  const isPast = now >= c.e;
  const details = c.details?.length ? `<span class="meta">${ICON_USER}<span>${esc(c.details.join(" · "))}</span></span>` : "";
  const location = c.location ? `<span class="meta">${ICON_PIN}<span>${esc(c.location)}</span></span>` : "";
  const tag = c.courseType ? `<span class="tag">${esc(c.courseType)}</span>` : "";
  const calChip = multi() ? `<span class="cal-chip">${esc(c.cal.name)}</span>` : "";
  const hw = hwCount ? `<span class="hw-flag">${ICON_HW}${plural(hwCount, "devoir")}</span>` : "";
  const mark = absenceOf(c);
  const abs = mark ? `<span class="abs-chip ${esc(mark.status)}">${STATUS[mark.status]}</span>` : "";
  let live = "";
  if (isNow) {
    const pct = Math.min(100, Math.max(0, ((now - c.s) / (c.e - c.s)) * 100));
    live = `<span class="now-badge"><span>En cours · fin dans ${fmtDuration(c.e - now)}</span>
              <span class="progress"><i data-css="width:${pct.toFixed(1)}%"></i></span></span>`;
  }
  return `<button type="button" class="card course${isNow ? " now" : ""}${isPast ? " past" : ""}${overlapping ? " overlapping" : ""}"
            data-key="${esc(c.key)}" data-css="--c:${courseColor(c)}" aria-label="${esc(courseLabel(c, now, hwCount))}">
    <span class="course-time" aria-hidden="true">
      ${c.allDay ? '<span class="start">Journée</span>' : `<span class="start">${fmtTime.format(c.s)}</span><span class="end">${fmtTime.format(c.e)}</span>`}
    </span>
    <span class="course-bar" aria-hidden="true"></span>
    <span class="course-body" aria-hidden="true">
      <span class="course-head"><span class="course-title">${esc(c.subject)}</span>${tag}</span>
      ${location}${details}${calChip || hw || abs ? `<span class="chips">${calChip}${hw}${abs}</span>` : ""}${live}
    </span>
  </button>`;
}

const skeletons = (n) => Array.from({ length: n }, () =>
  '<div class="skeleton" aria-hidden="true"><i></i><span><b></b><b></b><b></b></span></div>').join("");

/** Répartit les cours qui se chevauchent en colonnes côte à côte. */
function assignLanes(courses) {
  const placed = [];
  let group = [], groupEnd = 0;
  const close = () => {
    const lanes = Math.max(1, ...group.map((p) => p.lane + 1));
    for (const p of group) p.lanes = lanes;
    group = [];
    groupEnd = 0;
  };
  for (const c of courses) {
    if (c.s >= groupEnd) close();
    const busy = new Set(group.filter((p) => p.c.e > c.s).map((p) => p.lane));
    let lane = 0;
    while (busy.has(lane)) lane++;
    const p = { c, lane, lanes: 1 };
    group.push(p);
    placed.push(p);
    groupEnd = Math.max(groupEnd, c.e.getTime());
  }
  close();
  return placed;
}

function weekEvent(c, now, hwCount, { style = "", cls = "" } = {}) {
  const isNow = now >= c.s && now < c.e;
  const time = c.allDay ? "" : `<span class="wk-time">${fmtTime.format(c.s)} – ${fmtTime.format(c.e)}${c.courseType ? ` · ${esc(c.courseType)}` : ""}</span>`;
  return `<button type="button" class="wk-event${cls}${isNow ? " now" : ""}${now >= c.e ? " past" : ""}" data-key="${esc(c.key)}"
    data-css="--c:${courseColor(c)};${style}" title="${esc(courseText(c))}" aria-label="${esc(courseLabel(c, now, hwCount))}">
    ${time}<span class="wk-title">${esc(c.subject)}</span>
    ${absenceOf(c) ? `<span class="abs-chip ${esc(absenceOf(c).status)}">${STATUS[absenceOf(c).status]}</span>` : ""}
    ${hwCount ? `<span class="wk-meta wk-hw">${plural(hwCount, "devoir")}</span>` : ""}
    ${c.location ? `<span class="wk-meta">${esc(c.location)}</span>` : ""}
    ${c.details?.length ? `<span class="wk-meta">${esc(c.details.join(" · "))}</span>` : ""}
    ${multi() ? `<span class="wk-meta wk-cal">${esc(c.cal.name)}</span>` : ""}
  </button>`;
}

function weekGrid() {
  const now = nowWall();
  const days = visibleDays(startOfWeek(state.selected));
  const hwMap = homeworkByCourse();
  const hidden = (c) => state.settings.hidePast && sameDay(c.s, now) && c.e <= now;
  const perDay = days.map((d) => (state.byDay.get(dayKey(d)) ?? []).filter((c) => !hidden(c)));
  const timed = perDay.flat().filter((c) => !c.allDay);
  const anyAllDay = perDay.some((list) => list.some((c) => c.allDay));

  // Minutes depuis minuit ; un cours qui dépasse minuit s'arrête en bas de la colonne.
  const mins = (d) => d.getHours() * 60 + d.getMinutes();
  const endMins = (c) => (sameDay(c.s, c.e) ? mins(c.e) : 1440);
  const from = Math.floor(Math.min(480, ...timed.map((c) => mins(c.s))) / 60);
  const to = Math.ceil(Math.max(1080, ...timed.map(endMins)) / 60);
  const span = (to - from) * 60;
  const pct = (m) => ((m - from * 60) / span * 100).toFixed(3);

  const hours = Array.from({ length: to - from }, (_, i) =>
    `<span data-css="top:${pct((from + i) * 60)}%">${String(from + i).padStart(2, "0")}:00</span>`).join("");

  const heads = days.map((d) => {
    const isToday = sameDay(d, now);
    const n = state.byDay.get(dayKey(d))?.length ?? 0;
    const label = `${fmtTitle.format(d)}, ${n ? `${n} cours` : "aucun cours"}, ouvrir la vue jour`;
    return `<button type="button" class="wk-head${isToday ? " today" : ""}" data-open-day="${d.getTime()}"${isToday ? ' aria-current="date"' : ""} aria-label="${esc(label)}">
      <span>${esc(fmtDow.format(d).replace(".", ""))}</span><strong>${d.getDate()}</strong></button>`;
  }).join("");

  const allDay = !anyAllDay ? "" : `<span class="wk-corner">Journée</span>` + perDay.map((list) =>
    `<div class="wk-allday">${list.filter((c) => c.allDay).map((c) => weekEvent(c, now, hwMap.get(c.key) ?? 0, { cls: " all-day" })).join("")}</div>`).join("");

  const cols = days.map((d, i) => {
    const events = assignLanes(perDay[i].filter((c) => !c.allDay)).map(({ c, lane, lanes }) => {
      const top = mins(c.s);
      const height = (Math.max(30, endMins(c) - top) / span * 100).toFixed(3);
      const style = `top:${pct(top)}%;height:calc(${height}% - 3px);left:calc(${lane / lanes * 100}% + 3px);width:calc(${100 / lanes}% - 6px)`;
      return weekEvent(c, now, hwMap.get(c.key) ?? 0, { style });
    }).join("");
    const isToday = sameDay(d, now);
    const m = mins(now);
    const line = isToday && m >= from * 60 && m <= to * 60 ? `<i class="wk-now" data-css="top:${pct(m)}%" aria-hidden="true"></i>` : "";
    return `<div class="wk-col${isToday ? " today" : ""}" role="group" aria-label="${esc(fmtTitle.format(d))}">${events}${line}</div>`;
  }).join("");

  const empty = timed.length || anyAllDay ? "" : '<p class="wk-empty">Aucun cours cette semaine</p>';
  return `<div class="wk${anyAllDay ? " has-allday" : ""}" data-css="--days:${days.length};--hours:${to - from}">
    <span class="wk-corner"></span>${heads}${allDay}<div class="wk-hours" aria-hidden="true">${hours}</div>${cols}${empty}</div>`;
}

function renderDay() {
  const view = els.dayView;
  const loading = !hasCachedData() && state.syncing;
  view.setAttribute("aria-busy", String(loading));
  if (loading) { setHtml(view, skeletons(3)); return; }

  if (weekMode() && hasCachedData()) { setHtml(view, weekGrid()); return; }

  const all = state.byDay.get(dayKey(state.selected)) ?? [];
  const now = nowWall();
  let courses = all;
  let hidden = 0;
  if (state.settings.hidePast && sameDay(state.selected, now)) {
    courses = all.filter((c) => c.e > now);
    hidden = all.length - courses.length;
  }
  const hiddenNote = hidden ? `<p class="gap">${hidden} cours terminé${hidden > 1 ? "s masqués" : " masqué"}</p>` : "";

  if (!courses.length) {
    let msg;
    if (!state.settings.calendars.some((c) => c.visible)) {
      msg = "<strong>Tous les agendas sont masqués</strong><span>Réaffiche-les dans les réglages.</span>";
    } else if (!hasCachedData()) {
      const cals = visibleCals();
      const cal = cals.find(isBlocked) ?? cals.find((c) => state.errors.has(c.id)) ?? cals[0];
      const err = state.errors.get(cal.id);
      msg = isBlocked(cal) ? `<strong>Agenda illisible sur le web</strong><span>${esc(WEB_BLOCKED)}</span>`
        : err ? `<strong>Impossible de charger l'emploi du temps</strong><span>${esc(err)}</span>`
        : isWeb && isFileUrl(cal.url) ? "<strong>Cours à importer de nouveau</strong><span>Cet agenda vient d'un fichier .ics, absent de ta sauvegarde.</span>"
        : "<strong>Aucune donnée pour l'instant</strong>";
      if (isWeb) msg += icsButtons(cal);
    } else if (hidden) {
      msg = "<strong>Journée terminée</strong><span>Tous les cours d'aujourd'hui sont passés.</span>";
    } else {
      msg = "<strong>Aucun cours ce jour-là</strong>";
    }
    setHtml(view, `${hiddenNote}<div class="empty-state">${ICON_EMPTY}${msg}</div>`);
    return;
  }

  const hwMap = homeworkByCourse();
  const parts = [hiddenNote];
  let lastEnd = null; // fin la plus tardive vue jusqu'ici (gère 3 cours qui se chevauchent)
  for (const c of courses) {
    const overlapping = lastEnd !== null && c.s < lastEnd;
    if (overlapping) parts.push('<p class="gap overlap">En même temps que le cours précédent</p>');
    else if (lastEnd !== null && c.s - lastEnd >= 15 * 60000) parts.push(`<p class="gap">Pause · ${fmtDuration(c.s - lastEnd)}</p>`);
    parts.push(courseCard(c, now, overlapping, hwMap.get(c.key) ?? 0));
    if (lastEnd === null || c.e > lastEnd) lastEnd = c.e;
  }
  setHtml(view, parts.join(""));
}

const icsButtons = (cal) => `<div class="ics-actions"><button type="button" class="btn-primary" data-ics-for="${esc(cal.id)}">Importer un fichier .ics</button>
  ${isFileUrl(cal.url) || isNetworkError(state.errors.get(cal.id)) ? "" : `<button type="button" class="btn-secondary" data-ics-download="${esc(cal.id)}">Télécharger le .ics</button>`}</div>`;

// ---------- Version web : cours affichés sans synchronisation directe ----------

const NOTICE_KEY = "meridian-web-notice"; // dernier avertissement fermé
/** Premier agenda visible à signaler : bloqué, ou restauré d'une sauvegarde sans mise à jour depuis. */
function noticeCal() {
  if (!isWeb || !hasCachedData()) return null; // sans aucun cours, l'écran vide explique déjà tout
  const cals = visibleCals().filter((c) => !isFileUrl(c.url));
  return cals.find((c) => isBlocked(c) && !cacheOf(c.id))
    ?? cals.find((c) => cacheOf(c.id) && !fromFile(c) && (isBlocked(c) || cacheOf(c.id).fromBackup)) ?? null;
}
const noticeId = (cal) => `${cal.id}|${cacheOf(cal.id)?.fetchedAt ?? ""}`;

function renderWebNotice() {
  if (state.syncing) return; // pas de clignotement pendant l'essai
  const cal = noticeCal();
  let closed = null;
  try { closed = localStorage.getItem(NOTICE_KEY); } catch {}
  els.webNotice.hidden = !cal || closed === noticeId(cal);
  if (els.webNotice.hidden) { setHtml(els.webNotice, ""); return; }
  const entry = cacheOf(cal.id);
  const lead = multi() ? `« ${cal.name} » : c` : "C";
  const title = !entry ? `${lead}ours indisponibles sur le web`
    : `${lead}ours ${entry.fromBackup ? "de ta sauvegarde" : "enregistrés"}, ${fmtSync(new Date(entry.fetchedAt))}`;
  const why = isBlocked(cal) ? "Mise à jour directe bloquée par ton établissement." : "Pas encore mis à jour en direct.";
  setHtml(els.webNotice, `<p><strong>${esc(title)}</strong><small>${esc(why)}</small></p>
    <button type="button" class="text-btn small" data-ics-for="${esc(cal.id)}">Importer un .ics</button>
    <button type="button" class="icon-btn small" data-notice-close="${esc(noticeId(cal))}" aria-label="Fermer l'avertissement"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`);
}
els.webNotice.addEventListener("click", (e) => {
  const id = e.target.closest("[data-notice-close]")?.dataset.noticeClose;
  if (!id) return;
  try { localStorage.setItem(NOTICE_KEY, id); } catch {}
  els.webNotice.hidden = true;
});

const ICON_SYNC = '<svg class="spin" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>';
/** Échec dû au réseau (serveur injoignable), et non au lien lui-même. */
const isNetworkError = (msg) => /^(Serveur (trop lent|introuvable|inaccessible)|Erreur réseau|Pas de connexion)/.test(msg ?? "");

/** État de la synchronisation d'une liste d'agendas : genre (couleur), texte complet, mot court. */
function syncState(cals) {
  const at = oldestFetch();
  const failed = cals.filter((c) => state.errors.has(c.id));
  if (state.syncing) return { kind: "syncing", text: "Actualisation…", short: "Actualisation…" };
  if (state.offline || (failed.length && failed.length === cals.length && failed.every((c) => isNetworkError(state.errors.get(c.id))))) {
    return { kind: "offline", text: at ? `Hors ligne · données de ${fmtSync(at)}` : "Hors ligne", short: "Hors ligne" };
  }
  if (failed.length && at && failed.every((c) => isBlocked(c) && cacheOf(c.id))) {
    return { kind: "old", text: `Pas en direct · ${fmtSync(at)}`, short: "Pas de mise à jour directe sur le web" };
  }
  if (failed.length) {
    const what = failed.length > 1 ? `${failed.length} agendas non mis à jour` : `« ${failed[0].name} » non mis à jour`;
    return { kind: "error", text: what, short: failed.length > 1 ? `Erreur sur ${failed.length} agendas` : "Erreur sur un agenda" };
  }
  if (!at) return { kind: "none", text: "", short: "—" };
  if (Date.now() - at > OLD_DATA_MS) {
    return { kind: "old", text: "Données anciennes, à actualiser", short: "En ligne · données anciennes" };
  }
  return { kind: "ok", text: `À jour · ${fmtSync(at)}`, short: "En ligne" };
}

function renderStatus() {
  els.refreshBtn.disabled = state.syncing;
  els.refreshBtn.classList.toggle("syncing", state.syncing);
  const paint = (el, { kind, text }, title = "") => {
    el.className = `status is-${kind}`;
    setHtml(el, text ? `${kind === "syncing" ? ICON_SYNC : "<i></i>"}<span>${esc(text)}</span>` : "");
    el.title = title;
  };
  const visible = syncState(visibleCals());
  const err = visibleCals().map((c) => state.errors.get(c.id)).find(Boolean) ?? "";
  for (const el of [els.syncStatus, els.sideStatus]) paint(el, visible, err);
  // Réglages : tous les agendas comptent, même masqués.
  const all = syncState(state.settings.calendars);
  paint(els.syncState, { kind: all.kind, text: all.short });
  els.lastSync.textContent = fmtSync(oldestFetch());
}

window.addEventListener("offline", () => {
  state.offline = true;
  renderStatus();
  announce("Hors ligne, les derniers cours restent affichés");
});
window.addEventListener("online", () => {
  state.offline = false;
  if (!timersStarted) return;
  // Connexion revenue : on rattrape les échecs tout de suite.
  if (state.errors.size) state.lastAttempt = 0;
  if (shouldAutoRefresh() || state.errors.size) refresh();
  else renderStatus();
});

function render() {
  renderWeek();
  renderWebNotice();
  renderDay();
  renderStatus();
  renderHomework();
  renderTabbar();
  if (state.tab === "absences") renderAbsences();
  if (state.tab === "settings") renderSettings();
  if (isSearching()) runSearch();
}

function select(date, { announceDay = false } = {}) {
  state.selected = startOfDay(date);
  renderWeek();
  renderDay();
  playEnter();
  if (announceDay && weekMode()) {
    const n = visibleDays(startOfWeek(state.selected)).reduce((sum, d) => sum + (state.byDay.get(dayKey(d))?.length ?? 0), 0);
    announce(`Semaine du ${els.dayTitle.textContent}, ${n ? `${n} cours` : "aucun cours"}`);
  } else if (announceDay) {
    const n = state.byDay.get(dayKey(state.selected))?.length ?? 0;
    announce(`${els.dayTitle.textContent}, ${n ? `${n} cours` : "aucun cours"}`);
  }
}

/** Fait apparaître les cours en douceur, seulement quand on change de jour ou de semaine. */
function playEnter() {
  els.dayView.classList.remove("enter");
  if (reducedMotion()) return;
  void els.dayView.offsetWidth; // relance l'animation
  els.dayView.classList.add("enter");
  clearTimeout(playEnter.t);
  playEnter.t = setTimeout(() => els.dayView.classList.remove("enter"), 300);
}

// ---------------------------------------------------------------------------
// Annonces & toasts
// ---------------------------------------------------------------------------

/** Où le fichier a été enregistré, quand l'appareil le dit (la version web répond juste `true`). */
const savedIn = (place) => (typeof place === "string" ? ` dans ${place}` : "");

/** Montre qu'une action est en cours sur son bouton, et ignore les appuis répétés. */
async function busy(btn, action) {
  if (btn.getAttribute("aria-busy") === "true") return;
  btn.setAttribute("aria-busy", "true");
  try { await action(); } finally { btn.removeAttribute("aria-busy"); }
}

/** Bandeau du bas ; `undo` ajoute un bouton « Annuler » et une barre qui montre le temps restant (UNDO_MS). */
function toast(msg, undo = null) {
  const text = document.createElement("span");
  text.textContent = msg;
  els.toast.replaceChildren(text);
  // Une fenêtre ouverte recouvre toute la page : le bandeau s'affiche dedans.
  (openDialogs.filter((d) => d.open).pop() ?? document.body).append(els.toast);
  const hide = () => els.toast.classList.remove("show");
  if (undo) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "text-btn";
    btn.textContent = "Annuler";
    btn.addEventListener("click", () => { btn.disabled = true; hide(); undo(); }, { once: true });
    const time = document.createElement("i"); // recréée à chaque fois : la barre repart de zéro
    time.className = "toast-time";
    els.toast.append(btn, time);
  }
  els.toast.classList.toggle("has-action", !!undo);
  els.toast.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(hide, undo ? UNDO_MS : 3200);
}

function announce(msg) {
  els.announcer.textContent = "";
  setTimeout(() => { els.announcer.textContent = msg; }, 60);
}

// ---------------------------------------------------------------------------
// Copier / partager un cours (appui long ou fiche du cours)
// ---------------------------------------------------------------------------

function courseText(c) {
  const lines = [`${c.subject}${c.courseType ? ` (${c.courseType})` : ""}`];
  const date = fmtTitle.format(c.s);
  lines.push(c.allDay ? `${date} · toute la journée` : `${date} · ${fmtTime.format(c.s)} – ${fmtTime.format(c.e)}`);
  if (c.location) lines.push(`Salle : ${c.location}`);
  if (c.details?.length) lines.push(c.details.join(" · "));
  return lines.join("\n");
}

async function copyText(text) {
  try {
    // Dans l'app : presse-papiers natif (fonctionne aussi pendant un appui long tactile).
    if (isNative) await invoke("plugin:clipboard-manager|write_text", { text });
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

async function shareOrCopy(c, { preferShare = true } = {}) {
  const text = courseText(c);
  if (preferShare && navigator.share) {
    try { await navigator.share({ title: c.subject, text }); return; }
    catch (err) { if (err?.name === "AbortError") return; }
  }
  toast((await copyText(text)) ? "Infos du cours copiées" : "Copie impossible sur cet appareil");
}

// ---------------------------------------------------------------------------
// Fiche d'un cours + ajout de devoir
// ---------------------------------------------------------------------------

/** Échéance sans cours correspondant : la date seule, sous forme de « journée entière ». */
function dayOnly(h, day) {
  const cal = state.settings.calendars.find((c) => c.id === h.calendarId) ?? { id: null, name: "", color: subjectColor(h.subject) };
  return { subject: h.subject, cal, s: day, e: day, allDay: true, key: null, session: null, location: null };
}

/** « ven. 8 janv. » pour une date seule, « ven. 8 janv. à 10:15 » pour un cours. */
const fmtDue = (due) => (due.allDay ? fmtWhen(due.s).replace(/ à \d.*$/, "") : fmtWhen(due.s));

/**
 * Cours auquel se rattache un devoir : celui de la matière le jour `dueDate` s'il est
 * fixé (sinon la date seule), ou le prochain cours de la matière après `after`.
 */
function dueCourse(h) {
  const memoKey = `${h.calendarId}|${h.subject}|${h.dueDate ?? h.after}`;
  if (dueMemo.has(memoKey)) return dueMemo.get(memoKey);
  const key = subjectKey(h.subject);
  const day = parseDay(h.dueDate);
  const after = day ? null : new Date(h.after);
  const cal = state.settings.calendars.find((c) => c.id === h.calendarId);
  const sources = cal ? [cal] : state.settings.calendars;
  let best = null;
  for (const src of sources) {
    for (const c of coursesOf(src)) {
      // Une séance découpée compte pour un seul cours : son premier créneau.
      if (c.part || (day ? !sameDay(c.s, day) : c.anchor <= after) || (best && c.anchor >= best.anchor) || subjectKey(c.subject) !== key) continue;
      best = c;
    }
  }
  if (!best && day) best = dayOnly(h, day);
  dueMemo.set(memoKey, best);
  return best;
}

/** Cours à venir → devoir pour ce cours ; cours commencé ou passé → pour le suivant. */
const afterFor = (c) => (nowWall() < c.sessionStart ? new Date(c.anchor.getTime() - 1) : c.anchor);

function openCourse(c) {
  state.sheetCourse = c;
  els.courseTitle.textContent = c.subject;
  const rows = [
    `<p class="info-line">${ICON_CLOCK}<span>${esc(fmtTitle.format(c.s))}${c.allDay ? " · toute la journée" : c.manual ? ` · ${fmtDuration(c.e - c.s)}` : ` · ${fmtTime.format(c.s)} – ${fmtTime.format(c.e)}`}</span></p>`,
  ];
  if (c.corrected) {
    const [s, e] = c.original;
    rows.push(`<p class="info-line muted">${ICON_EDIT}<span>${esc(`Horaire corrigé d'après la description (${fmtTime.format(s)} – ${fmtTime.format(e)} dans l'agenda)`)}</span></p>`);
  }
  if (c.courseType) rows.push(`<p class="info-line"><span class="tag" data-css="--c:${courseColor(c)}">${esc(c.courseType)}</span></p>`);
  if (c.location) rows.push(`<p class="info-line">${ICON_PIN}<span>${esc(c.location)}</span></p>`);
  if (c.details?.length) rows.push(`<p class="info-line">${ICON_USER}<span>${esc(c.details.join(" · "))}</span></p>`);
  if (state.settings.calendars.length > 1) rows.push(`<p class="info-line">${ICON_CAL}<span>${esc(c.cal.name)}</span></p>`);
  setHtml(els.courseInfo, rows.join(""));
  els.courseInfo.style.setProperty("--c", courseColor(c));
  els.shareCourse.hidden = !navigator.share;
  // Absence saisie à la main : ce n'est pas un cours, donc ni copie ni devoir.
  els.courseHw.hidden = els.copyCourse.parentElement.hidden = !!c.manual;
  els.hwText.value = "";
  renderCourseHomework();
  renderCourseAbsence();
  els.courseSheet.showModal();
}

function renderCourseHomework() {
  const c = state.sheetCourse;
  if (!c) return;
  const items = state.homework.filter((h) => dueCourse(h)?.session === c.session);
  setHtml(els.courseHwList, items.map((h) =>
    `<li class="${h.done ? "done" : ""}">${ICON_HW}<span>${esc(h.text)}</span></li>`).join(""));
  els.courseHwList.hidden = !items.length;
  const due = dueCourse({ subject: c.subject, calendarId: c.cal.id, after: afterFor(c).toISOString() });
  els.hwDue.textContent = due
    ? `Pour le cours ${due.session === c.session ? "ci-dessus" : "suivant"} : ${fmtWhen(due.s)}`
    : "Aucun prochain cours de cette matière trouvé : le devoir sera ajouté sans date.";
}

els.hwForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = els.hwText.value.trim();
  const c = state.sheetCourse;
  if (!text || !c) { els.hwText.focus(); return; }
  const item = {
    id: uid(), subject: c.subject, text, done: false, calendarId: c.cal.id,
    after: afterFor(c).toISOString(), createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  updateHomework((list) => [...list, item]);
  const due = dueCourse(item);
  els.courseSheet.close();
  toast(due ? `Devoir ajouté pour ${fmtWhen(due.s)}` : "Devoir ajouté");
});

els.copyCourse.addEventListener("click", () => state.sheetCourse && shareOrCopy(state.sheetCourse, { preferShare: false }));
els.shareCourse.addEventListener("click", () => state.sheetCourse && shareOrCopy(state.sheetCourse));
els.courseSheet.addEventListener("close", () => { state.sheetCourse = null; });

// ---------------------------------------------------------------------------
// Devoirs
// ---------------------------------------------------------------------------

/** Mise à jour optimiste : affichage immédiat, enregistrement ensuite, retour arrière si échec. */
function updateHomework(fn) {
  saveList("homework", fn, "Devoir non enregistré", () => { dueMemo = new Map(); renderHomework(); renderDay(); });
}

let edits = 0; // change à chaque modification faite ici

/** `base` : la version web y repère ce qu'un autre onglet a changé entre-temps. */
function saveList(name, fn, failure, redraw) {
  const base = state[name];
  const items = state[name] = fn(base);
  edits++;
  redraw();
  invoke(`save_${name}`, { items, base }).then(autoBackup.schedule, (err) => {
    // Une modification plus récente contient déjà celle-ci : ne pas l'annuler avec elle.
    if (state[name] === items) { state[name] = base; redraw(); }
    toast(`${failure} : ${err}`);
  });
}

function homeworkItem({ h, due }, now) {
  const picking = !!state.picking;
  const color = due ? courseColor(due) : subjectColor(h.subject);
  let when = "Prochain cours introuvable dans l'emploi du temps";
  let cls = "";
  if (due) {
    when = `Pour ${fmtDue(due)}`;
    const limit = due.allDay ? addDays(startOfDay(due.s), 1) : due.s;
    if (!h.done && limit <= now) { when = `${due.session ? "Cours passé" : "Date passée"} (${fmtDay.format(due.s)})`; cls = " late"; }
    else if (!h.done && due.s - now < DAY_MS) cls = " soon";
  }
  const body = `<div class="hw-body">
      <p class="hw-subject">${esc(h.subject)}</p>
      <p class="hw-text">${esc(h.text)}</p>
      <p class="hw-due${cls}">${esc(when)}</p>
    </div>`;
  if (picking) {
    return `<li><label class="hw-item hw-pick" data-css="--c:${color}">
      <input type="checkbox" data-pick="${esc(h.id)}" ${state.picking.has(h.id) ? "checked" : ""}>${body}</label></li>`;
  }
  return `<li class="hw-item${h.done ? " done" : ""}" data-css="--c:${color}">
    <input type="checkbox" class="hw-check" data-id="${esc(h.id)}" ${h.done ? "checked" : ""}
           aria-label="${esc(`${h.done ? "Fait" : "À faire"} : ${h.text}, ${h.subject}`)}">
    ${body}
    <button type="button" class="icon-btn small" data-share="${esc(h.id)}" aria-label="${esc(`Partager le devoir : ${h.text}`)}">${ICON_SHARE}</button>
    <button type="button" class="icon-btn small" data-del="${esc(h.id)}" aria-label="${esc(`Supprimer le devoir : ${h.text}`)}">${ICON_TRASH}</button>
  </li>`;
}

function renderHomework() {
  const now = nowWall();
  const items = state.homework.map((h) => ({ h, due: dueCourse(h) }));
  const todo = items.filter((x) => !x.h.done).sort((a, b) => (a.due?.s ?? Infinity) - (b.due?.s ?? Infinity));
  const done = items.filter((x) => x.h.done).sort((a, b) => b.h.createdAt.localeCompare(a.h.createdAt));

  els.hwBadge.hidden = !todo.length;
  els.hwBadge.textContent = todo.length > 99 ? "99+" : String(todo.length);
  els.hwBadge.setAttribute("aria-label", plural(todo.length, "devoir") + " à faire");
  els.hwShareAll.disabled = !todo.length;
  if (state.picking) {
    // Un devoir supprimé ou fini entre-temps n'est plus partageable.
    const ids = new Set(todo.map((x) => x.h.id));
    state.picking = ids.size ? new Set([...state.picking].filter((id) => ids.has(id))) : null;
  }
  els.hwCount.textContent = todo.length ? `${todo.length} à faire` : "Tout est fait";
  renderPickBar();

  if (!items.length) {
    setHtml(els.hwView, `<div class="empty-state">${ICON_HW}<strong>Aucun devoir</strong>
      <span>Utilise l'ajout rapide, ou touche un cours dans l'emploi du temps : la date sera celle du prochain cours de la matière.</span></div>`);
    return;
  }
  const section = (title, list) => list.length
    ? `<section class="hw-section" aria-label="${esc(title)}"><h2>${esc(title)}</h2><ul class="card hw-list">${list.map((x) => homeworkItem(x, now)).join("")}</ul></section>`
    : "";
  setHtml(els.hwView, section("À faire", todo) + (state.picking ? "" : section("Terminés", done)));
}

els.hwView.addEventListener("change", (e) => {
  const pick = e.target.dataset.pick;
  if (pick) {
    if (e.target.checked) state.picking.add(pick); else state.picking.delete(pick);
    renderPickBar();
    return;
  }
  const box = e.target.closest(".hw-check");
  if (!box) return;
  const id = box.dataset.id;
  updateHomework((list) => list.map((h) => (h.id === id ? { ...h, done: box.checked, updatedAt: new Date().toISOString() } : h)));
  announce(box.checked ? "Devoir marqué comme fait" : "Devoir remis à faire");
  // Le rendu a recréé la liste : on garde le focus sur la même case.
  const fresh = document.querySelector(`.hw-check[data-id="${CSS.escape(id)}"]`);
  fresh?.focus();
  fresh?.closest(".hw-item").classList.add("pop");
});

els.hwView.addEventListener("click", (e) => {
  const share = e.target.closest("[data-share]")?.dataset.share;
  if (share) { shareHomework(state.homework.filter((h) => h.id === share)); return; }
  const btn = e.target.closest("[data-del]");
  if (!btn) return;
  const id = btn.dataset.del;
  const out = takeOut(state.homework, id);
  if (!out) return;
  updateHomework(() => out.rest);
  toast("Devoir supprimé", () => { updateHomework(out.undo); announce("Devoir restauré"); });
  els.hwTitle.focus({ preventScroll: true });
});

// ---------- Ajout rapide ----------

/** Matières connues, celles dont un cours approche en premier. */
function knownSubjects() {
  const now = nowWall();
  const map = new Map();
  for (const c of state.courses) {
    const key = subjectKey(c.subject);
    const wait = c.e >= now ? c.s - now : Number.MAX_SAFE_INTEGER;
    if (!map.has(key) || wait < map.get(key).wait) map.set(key, { key, subject: c.subject, calendarId: c.cal.id, wait });
  }
  return [...map.values()].sort((a, b) => a.wait - b.wait);
}

const NO_SUBJECT = "Autre";
const quick = { subjects: [], text: "", subjectEdited: false, dayEdited: false };

function makeHomework({ subject, calendarId = null, text, day = null }) {
  const stamp = new Date().toISOString();
  const item = { id: uid(), subject, text, done: false, calendarId, after: stamp, createdAt: stamp, updatedAt: stamp };
  if (day) {
    item.dueDate = day;
    item.after = new Date(toInstant(parseDay(day)).getTime() - 1).toISOString();
  }
  return item;
}

/** Devoir décrit par l'aperçu, ou null s'il manque le titre. */
function quickDraft() {
  if (!quick.text) return null;
  const chosen = quick.subjects.find((s) => s.key === els.quickSubject.value);
  return makeHomework({ subject: chosen?.subject ?? NO_SUBJECT, calendarId: chosen?.calendarId, text: quick.text,
    day: parseDay(els.quickDay.value) ? els.quickDay.value : null });
}

function renderQuickWhen() {
  const draft = quickDraft();
  const due = draft && dueCourse(draft);
  els.quickText.textContent = quick.text || "Ajoute ce qu'il y a à faire";
  els.quickWhen.textContent = !draft ? "" : due ? `Pour ${fmtDue(due)}${draft.dueDate ? "" : " (prochain cours)"}` : "Sans date";
  els.quickForm.querySelector(".btn-primary").disabled = !draft;
}

els.quickInput.addEventListener("input", () => {
  const value = els.quickInput.value;
  els.quickPreview.hidden = !value.trim();
  if (!value.trim()) { quick.subjectEdited = quick.dayEdited = false; return; }
  if (!quick.subjects.length || els.quickSubject.dataset.stale) {
    quick.subjects = knownSubjects();
    delete els.quickSubject.dataset.stale;
    const current = els.quickSubject.value;
    els.quickSubject.replaceChildren(new Option(NO_SUBJECT, ""), ...quick.subjects.map((s) => new Option(s.subject, s.key)));
    els.quickSubject.value = current;
  }
  const { match, day, text } = parseQuick(value, { today: startOfDay(nowWall()), subjects: quick.subjects });
  quick.text = text;
  // Un choix fait à la main n'est plus remplacé pendant la frappe.
  if (!quick.subjectEdited) els.quickSubject.value = match?.key ?? "";
  if (!quick.dayEdited) els.quickDay.value = day ?? "";
  renderQuickWhen();
});
els.quickInput.addEventListener("focus", () => { els.quickSubject.dataset.stale = "1"; });
els.quickSubject.addEventListener("change", () => { quick.subjectEdited = true; renderQuickWhen(); });
els.quickDay.addEventListener("change", () => { quick.dayEdited = true; renderQuickWhen(); });
els.quickForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const draft = quickDraft();
  if (!draft) { els.quickInput.focus(); return; }
  updateHomework((list) => [...list, draft]);
  const due = dueCourse(draft);
  els.quickInput.value = "";
  els.quickInput.dispatchEvent(new Event("input"));
  els.quickInput.focus();
  toast(due ? `Devoir ajouté pour ${fmtDue(due)}` : "Devoir ajouté sans date");
});

// ---------- Partage : QR code, code texte, lien meridian:// ----------

const homeworkDay = (h) => { const due = dueCourse(h); return due ? isoDay(due.s) : null; };
/** Deux devoirs identiques ont la même matière, le même texte et la même date. */
const homeworkKey = (h) => `${subjectKey(h.subject)}|${norm(h.text).replace(/\s+/g, " ").trim()}|${homeworkDay(h) ?? ""}`;

/** QR code dessiné ici, sans service externe. Toujours noir sur blanc pour rester lisible. */
function drawQr(text) {
  const qr = qrcode(0, text.length < 500 ? "M" : "L");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), quiet = 4, size = n + 2 * quiet;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  const make = (tag, attrs) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const svg = make("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": "QR code des devoirs", "shape-rendering": "crispEdges" });
  svg.append(make("rect", { width: size, height: size, fill: "#fff" }), make("path", { d, fill: "#000" }));
  return svg;
}

function shareHomework(list) {
  const items = list.map((h) => ({ subject: h.subject, text: h.text, day: homeworkDay(h) }));
  if (!items.length) return;
  const code = encodeHomework(items);
  if (items.length > MAX_SHARED || code.length > MAX_CODE) {
    toast(`Trop de devoirs pour un seul partage (${MAX_SHARED} au plus) : réduis la sélection.`);
    return;
  }
  const link = LINK_PREFIX + code;
  const fits = link.length <= MAX_QR_CHARS;
  els.shareInfo.textContent = `${plural(items.length, "devoir")}. Seuls la matière, le texte et la date sont partagés.`;
  els.shareQr.replaceChildren(...(fits ? [drawQr(link)] : []));
  els.shareQr.hidden = !fits;
  els.shareQrHint.textContent = fits
    ? "À scanner avec l'appareil photo d'un téléphone Android où Meridian est installé. Sinon, envoie le code texte."
    : "Trop de contenu pour un QR code facile à scanner. Envoie le code texte ci-dessous, ou sélectionne moins de devoirs.";
  els.shareCode.value = code;
  els.shareSend.hidden = !navigator.share;
  els.shareSheet.showModal();
}

// ---------- Sélection de plusieurs devoirs ----------

const pickable = () => state.homework.filter((h) => !h.done);

function renderPickBar() {
  const on = !!state.picking, n = state.picking?.size ?? 0;
  els.hwSelectBar.hidden = !on;
  els.hwShareRow.hidden = els.quickForm.hidden = on;
  if (!on) return;
  els.hwCount.textContent = n ? `${n} sélectionné${n > 1 ? "s" : ""}` : "Choisis les devoirs à partager";
  els.hwSelectAll.textContent = n === pickable().length ? "Tout désélectionner" : "Tout sélectionner";
  els.hwSelectShare.disabled = !n;
  els.hwSelectShare.textContent = n ? `Partager (${n})` : "Partager";
}

function setPicking(ids) {
  state.picking = ids;
  renderHomework();
}

els.hwShareAll.addEventListener("click", () => {
  setPicking(new Set());
  window.scrollTo(0, 0);
  els.hwTitle.focus({ preventScroll: true });
});
els.hwSelectCancel.addEventListener("click", () => { setPicking(null); els.hwShareAll.focus(); });
els.hwSelectAll.addEventListener("click", () => {
  const all = pickable();
  setPicking(new Set(state.picking.size === all.length ? [] : all.map((h) => h.id)));
});
els.hwSelectShare.addEventListener("click", () => {
  const due = (h) => dueCourse(h)?.s ?? Infinity;
  shareHomework(pickable().filter((h) => state.picking.has(h.id)).sort((a, b) => due(a) - due(b)));
});
els.shareSheet.addEventListener("close", () => { if (state.picking) setPicking(null); });
els.shareCode.addEventListener("focus", () => els.shareCode.select());
els.shareCopy.addEventListener("click", async () => {
  toast((await copyText(els.shareCode.value)) ? "Code copié" : "Copie impossible sur cet appareil");
});
els.shareSend.addEventListener("click", () => {
  navigator.share({ title: "Devoirs Meridian", text: els.shareCode.value }).catch(() => {});
});

let received = [];

function renderReceived() {
  els.receiveError.textContent = "";
  received = [];
  if (els.receiveCode.value.trim()) {
    try {
      const subjects = knownSubjects();
      const known = new Set(state.homework.map(homeworkKey));
      received = decodeHomework(els.receiveCode.value).map((h) => {
        const mine = subjects.find((s) => s.key === subjectKey(h.subject));
        const item = makeHomework({ ...h, calendarId: mine?.calendarId });
        const key = homeworkKey(item);
        const duplicate = known.has(key);
        known.add(key);
        return { item, duplicate, checked: !duplicate };
      });
    } catch (err) { els.receiveError.textContent = err.message; }
  }
  const doubles = received.filter((r) => r.duplicate).length;
  const summary = received.length ? `<li class="hint">${plural(received.length, "devoir")} dans ce partage${doubles ? ` · ${plural(doubles, "doublon")} ignoré${doubles > 1 ? "s" : ""}` : ""}</li>` : "";
  setHtml(els.receiveList, summary + received.map(({ item, duplicate, checked }, i) => {
    const due = dueCourse(item);
    return `<li><label class="receive-item"><input type="checkbox" data-i="${i}" ${checked ? "checked" : ""} ${duplicate ? "disabled" : ""}>
      <span class="row-text"><span>${esc(item.text)}</span><small>${esc(`${item.subject} · ${due ? fmtDue(due) : "sans date"}${duplicate ? " · déjà présent" : ""}`)}</small></span></label></li>`;
  }).join(""));
  renderReceiveCount();
}

function renderReceiveCount() {
  const n = received.filter((r) => r.checked).length;
  els.receiveAdd.disabled = !n;
  els.receiveAdd.textContent = n ? `Ajouter ${plural(n, "devoir")}` : received.length ? "Rien de nouveau à ajouter" : "Ajouter";
}

function openReceive(code = "") {
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  els.receiveCode.value = code;
  renderReceived();
  els.receiveSheet.showModal();
}

// Seule l'application Android ouvre les liens meridian:// d'un QR code.
els.receiveScan.hidden = !(isNative && /Android/.test(navigator.userAgent));
els.hwImportBtn.addEventListener("click", () => openReceive());
els.receiveCode.addEventListener("input", renderReceived);
els.receiveList.addEventListener("change", (e) => {
  const r = received[Number(e.target.dataset.i)];
  if (r) { r.checked = e.target.checked; renderReceiveCount(); }
});
els.receiveForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const items = received.filter((r) => r.checked).map((r) => r.item);
  if (!items.length) return;
  updateHomework((list) => [...list, ...items]);
  els.receiveSheet.close();
  toast(`${plural(items.length, "devoir")} ajouté${items.length > 1 ? "s" : ""}`);
});

/** Lien ouvert par le système : aperçu seulement, jamais d'ajout automatique. */
function openLinks(urls) {
  const url = (urls ?? []).find((u) => typeof u === "string" && /^(meridian|mzecal):\/\/homework\/?\?d=/i.test(u));
  if (url) openReceive(url);
}

// ---------- Sauvegarde .json ----------

els.backupExport.addEventListener("click", () => busy(els.backupExport, async () => {
  try {
    const saved = await invoke("export_backup", { content: makeBackup(state) });
    if (saved) toast(`Sauvegarde enregistrée${savedIn(saved)}. Elle contient tes liens d'agenda : garde-la pour toi.`);
  } catch (err) { toast(`Export impossible : ${err}`); }
}));

// Copie automatique, à côté des données de l'application. Un navigateur ne peut pas écrire
// un fichier sans fenêtre : seulement dans les applications Windows et Android.
const AUTO_BACKUP_KEY = "mze-auto-backup"; // { at, place } de la dernière réussite
const lastAutoBackup = () => { try { return JSON.parse(localStorage.getItem(AUTO_BACKUP_KEY)); } catch { return null; } };
let autoBackupError = "";

const autoBackup = createAutoBackup({
  async write() {
    const { settings, homework, absences } = state;
    if (!isNative || !settings.autoBackup) return;
    if (!settings.calendars.length && !homework.length && !absences.length) return; // rien à protéger
    try {
      const place = await invoke("auto_backup", { content: makeBackup(state), first: !lastAutoBackup() });
      autoBackupError = place ? "" : "Indisponible avant Android 10 : utilise « Exporter mes données ».";
      if (place) localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify({ at: new Date().toISOString(), place }));
    } catch (err) {
      autoBackupError = "Le dernier essai a échoué, l'application réessaiera au prochain changement.";
      console.warn("Sauvegarde auto :", String(err));
    }
    renderAutoBackup();
  },
});

function renderAutoBackup() {
  els.autoBackupRow.hidden = !isNative;
  els.optAutoBackup.checked = state.settings.autoBackup;
  const last = lastAutoBackup();
  const done = last && !Number.isNaN(Date.parse(last.at)) ? `Dernière sauvegarde : ${fmtBackup.format(new Date(last.at))}, dans ${last.place}.` : "Pas encore de sauvegarde.";
  els.autoBackupInfo.textContent = [done, state.settings.autoBackup ? autoBackupError : ""].filter(Boolean).join(" ");
}
// L'application peut être fermée juste après : ne pas attendre le délai.
document.addEventListener("visibilitychange", () => { if (document.hidden) autoBackup.flush(); });

let backup = null;
const mergeOptions = () => ({ newId: uid, homeworkKey, preferences: els.backupPrefs.checked });

for (const btn of document.querySelectorAll("[data-backup-import]")) btn.addEventListener("click", () => els.backupFile.click());
els.backupFile.addEventListener("change", async () => {
  const file = els.backupFile.files[0];
  els.backupFile.value = "";
  if (!file) return;
  try {
    if (!file.size) throw new Error("Ce fichier est vide : la sauvegarde n'a pas été écrite. Refais un export depuis l'application.");
    if (file.size > MAX_BACKUP_BYTES) throw new Error("Ce fichier est trop gros pour une sauvegarde Meridian.");
    backup = readBackup(await file.text(), { files: isWeb });
  } catch (err) { toast(err.message); return; }
  els.backupPrefs.checked = !state.settings.calendars.length; // app vide : on reprend tout
  const { stats } = mergeBackup(state, backup, mergeOptions());
  els.backupInfo.textContent = `${backup.exportedAt ? `Sauvegarde du ${fmtTitle.format(wall(backup.exportedAt))}. ` : ""}Rien n'est supprimé ici ; si un élément existe des deux côtés, le plus récent est gardé.${backup.ignored ? ` ${backup.ignored} élément(s) illisible(s) ignoré(s).` : ""}${isWeb && stats.calendars && backup.calendars.some((c) => !isFileUrl(c.url) && !backup.schedule.has(c.id)) ? " Elle ne contient pas les cours : si ton établissement bloque les sites web, refais l'export depuis l'application à jour, ou importe un fichier .ics." : ""}`;
  const line = (label, added, updated = 0) => `<li class="row"><span>${label}</span><span class="muted">${added} à ajouter${updated ? `, ${updated} à mettre à jour` : ""}</span></li>`;
  setHtml(els.backupStats, line("Agendas", stats.calendars) + (stats.courses ? line("Cours enregistrés", stats.courses) : "") + line("Devoirs", stats.homework, stats.homeworkUpdated) + line("Absences", stats.absences, stats.absencesUpdated));
  els.backupSheet.showModal();
});

els.backupConfirm.addEventListener("click", () => busy(els.backupConfirm, async () => { // `busy` arrête toujours le spinner
  if (!backup) return;
  const wasEmpty = !state.settings.calendars.length;
  let merged, stored;
  try {
    merged = mergeBackup(state, backup, mergeOptions());
    edits++;
    stored = await storeBackup(invoke, { settings: state.settings, homework: state.homework, absences: state.absences }, merged);
  } catch (err) {
    toast(`Import impossible : ${err?.message ?? err}`);
    return;
  }
  state.settings = stored.settings;
  state.homework = merged.homework;
  state.absences = merged.absences;
  Object.assign(state.cache.calendars, merged.restored); // affichés tout de suite, avant tout essai réseau
  autoBackup.schedule();
  backup = null;
  els.backupSheet.close();
  applyTheme(state.settings.theme);
  applyMotion(state.settings.animations);
  rebuild();
  if (state.settings.calendars.length) {
    if (wasEmpty) { state.selected = lastToday = startOfDay(nowWall()); startTimers(); }
    showApp();
    refresh({ quiet: true }); // jamais attendu : un établissement injoignable ne retient pas l'import
  }
  toast(stored.cacheError ? `Données importées, mais les cours ne sont pas enregistrés sur cet appareil : ${stored.cacheError}` : "Données importées");
}));

// ---------------------------------------------------------------------------
// Absences
// ---------------------------------------------------------------------------

const absenceOf = (c) => findRecord(state.absences, c, toInstant(c.s));

function updateAbsences(fn) {
  saveList("absences", fn, "Absence non enregistrée", () => { renderDay(); renderAbsences(); renderCourseAbsence(); });
}

/** Marquage dans la fiche : seulement pour un cours commencé, ou déjà marqué. */
function renderCourseAbsence() {
  const c = state.sheetCourse;
  if (!c) return;
  const mark = absenceOf(c);
  els.absGroup.hidden = c.allDay || (nowWall() < c.s && !mark);
  for (const r of document.querySelectorAll('input[name="absStatus"]')) r.checked = r.value === mark?.status;
  els.absReasonRow.hidden = mark?.status !== "justified";
  if (document.activeElement !== els.absReason) els.absReason.value = mark?.reason ?? "";
  els.absClear.hidden = !mark;
  els.absClear.textContent = mark && isAbsence(mark) ? "Supprimer cette absence" : "Effacer le marquage";
}

function markCourse(status) {
  const c = state.sheetCourse;
  if (!c) return;
  updateAbsences((list) => setRecord(list, c, status, { s: toInstant(c.s), e: toInstant(c.e), reason: els.absReason.value }));
}

for (const radio of document.querySelectorAll('input[name="absStatus"]')) {
  radio.addEventListener("change", () => { markCourse(radio.value); announce(`${STATUS[radio.value]}, enregistré`); });
}
els.absReason.addEventListener("change", () => markCourse("justified"));
els.absReason.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); els.absReason.blur(); } });
els.absClear.addEventListener("click", () => {
  const mark = state.sheetCourse && absenceOf(state.sheetCourse);
  if (!mark) return;
  els.absReason.value = "";
  els.courseSheet.close(); // le bandeau « Annuler » est sous la fiche
  removeAbsence(mark.id);
});

function removeAbsence(id) {
  const out = takeOut(state.absences, id);
  if (!out) return;
  const what = isAbsence(out.item) ? "Absence" : "Présence";
  updateAbsences(() => out.rest);
  toast(`${what} supprimée`, () => { updateAbsences(out.undo); announce(`${what} restaurée`); });
}

/** Cours reconstitué depuis le relevé, quand l'agenda ne le contient plus. */
function courseFromRecord(r) {
  const cal = state.settings.calendars.find((c) => c.id === r.calendarId)
    ?? { id: r.calendarId, name: isManual(r) ? "Ajout manuel" : "Agenda supprimé", color: CAL_COLORS[0][0], url: "" };
  const s = wall(r.start);
  return { key: r.id, session: r.id, cal, subject: r.subject, courseType: r.courseType, location: r.location, details: [],
    s, e: wall(r.end), sessionStart: s, anchor: new Date(r.start), part: 0, corrected: false, allDay: false,
    manual: isManual(r) };
}

function renderAbsences() {
  const v = absenceView();
  renderQuotas(v);
  const t = totals(v.records);
  els.absCount.textContent = `${t.count ? plural(t.count, "absence") : "Aucune absence"} · ${v.label.toLowerCase()}`;
  const subjects = bySubject(v.records, subjectKey);
  const max = subjects[0]?.total || 1;
  setHtml(els.absSummary, `
    <dl class="card abs-totals">
      <div><dt>Total manqué</dt><dd>${t.total ? fmtDuration(t.total) : "0 h"}</dd></div>
      <div class="unjustified"><dt>Non justifié</dt><dd>${t.unjustified ? fmtDuration(t.unjustified) : "0 h"}</dd></div>
      <div class="justified"><dt>Justifié</dt><dd>${t.justified ? fmtDuration(t.justified) : "0 h"}</dd></div>
    </dl>
    ${subjects.length ? `<section class="group" aria-label="Par matière"><h2>Par matière</h2><ul class="card list">${subjects.map((g) => `
      <li class="abs-subject">
        <span class="abs-name">${esc(g.subject)}</span><strong>${fmtDuration(g.total)}</strong>
        <span class="abs-bar" aria-hidden="true"><i class="unjustified" data-css="width:${(g.unjustified / max * 100).toFixed(1)}%"></i><i class="justified" data-css="width:${(g.justified / max * 100).toFixed(1)}%"></i></span>
        <small>${plural(g.count, "absence")}${g.unjustified ? ` · ${fmtDuration(g.unjustified)} non justifiées` : " · tout est justifié"}</small>
      </li>`).join("")}</ul></section>` : ""}`);

  // Matières proposées : toutes celles qui ont un relevé.
  const names = new Map(state.absences.map((r) => [subjectKey(r.subject), r.subject]));
  const chosen = names.has(els.absSubject.value) ? els.absSubject.value : "";
  setHtml(els.absSubject, `<option value="">Toutes les matières</option>` + [...names]
    .sort((a, b) => a[1].localeCompare(b[1], "fr")).map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join(""));
  els.absSubject.value = chosen;
  els.absFilter.closest(".abs-filters").hidden = !state.absences.length;

  const days = Number(els.absPeriod.value);
  const since = days ? toInstant(addDays(startOfDay(nowWall()), -days)) : null;
  const list = filterRecords(state.absences, { filter: els.absFilter.value, subject: chosen, since }, subjectKey);
  if (!list.length) {
    setHtml(els.absHistory, `<div class="empty-state">${ICON_ABSENT}<strong>${state.absences.length ? "Rien pour ces filtres" : "Aucun relevé"}</strong>
      <span>${state.absences.length ? "Change le statut, la matière ou la période." : "Touche « Ajouter une absence », ou un cours commencé ou passé dans l'emploi du temps."}</span></div>`);
    return;
  }
  const sum = totals(list).total;
  setHtml(els.absHistory, `<p class="search-count">${`${list.length} cours`}${sum ? ` · ${fmtDuration(sum)} manquées` : ""}</p>
    <ul class="card list">${list.map((r) => {
      const s = wall(r.start), e = wall(r.end);
      const when = isManual(r) ? fmtDuration(durationMs(r)) : `${fmtTime.format(s)} – ${fmtTime.format(e)}`;
      return `<li class="abs-line"><button type="button" class="abs-item" data-abs="${esc(r.id)}">
        <span class="row-text"><span>${esc(r.subject)}</span>
          <small>${esc(`${fmtDay.format(s)} · ${when}${r.reason ? ` · ${r.reason}` : ""}`)}</small></span>
        <span class="abs-chip ${esc(r.status)}">${STATUS[r.status]}</span></button>
        <button type="button" class="icon-btn small" data-abs-del="${esc(r.id)}" aria-label="${esc(`Supprimer : ${r.subject}, ${fmtDay.format(s)}`)}">${ICON_TRASH}</button></li>`;
    }).join("")}</ul>`);
}

for (const el of [els.absFilter, els.absSubject, els.absPeriod]) el.addEventListener("change", renderAbsences);
els.absHistory.addEventListener("click", (e) => {
  const del = e.target.closest("[data-abs-del]")?.dataset.absDel;
  if (del) { removeAbsence(del); els.absTitle.focus({ preventScroll: true }); return; }
  const id = e.target.closest("[data-abs]")?.dataset.abs;
  const r = state.absences.find((x) => x.id === id);
  if (r) openCourse(state.byKey.get(id) ?? state.courses.find((c) => absenceOf(c) === r) ?? courseFromRecord(r));
});

// ---------- Seuils 5 % / 10 % ----------

const mainCal = () => state.settings.calendars[0];
let absView = null; // "1", "2" ou "custom" ; null = la période du jour

/** Période du calcul : son volume d'heures (premier agenda seulement) et ses absences. */
function absenceView() {
  const now = nowWall(), custom = state.settings.customPeriod;
  const own = custom && { id: "custom", from: parseDay(custom.from), to: addDays(parseDay(custom.to), 1) };
  const current = own && now >= own.from && now < own.to ? own : currentSemester(now);
  const period = absView === "custom" && own ? own : absView && absView !== "custom" ? semesters(now)[Number(absView) - 1] : current;
  const label = period.id === "custom" ? "Période personnalisée" : period.id === currentSemester(now).id ? "Semestre en cours" : `Semestre ${period.n}`;
  return { ...measure(period), label, choice: period.n ? String(period.n) : "custom",
    records: state.absences.filter((r) => { const s = wall(r.start); return s >= period.from && s < period.to; }) };
}

function measure(period) {
  const auto = courseHours(mainCal() ? coursesOf(mainCal()) : [], period);
  const manual = state.settings.periodHours?.[period.id] ?? null;
  return { period, auto, manual, ms: manual ? manual * 3_600_000 : auto.ms };
}

const fmtHours = (ms) => (ms >= 60_000 ? fmtDuration(ms) : "0 h");
const LEVELS = { ok: "OK", near: "Proche du seuil", over: "Seuil dépassé" };

function renderQuotas(v) {
  for (const r of document.querySelectorAll('input[name="absView"]')) r.checked = r.value === v.choice;
  const range = v.period.id === "custom" ? [v.period.from, addDays(v.period.to, -1)] : v.auto.ms ? [v.auto.first, v.auto.last] : null;
  const dates = range ? ` (du ${fmtShort.format(range[0])} au ${fmtShort.format(range[1])})` : "";
  const basis = v.ms ? `${v.label} — calculé sur ${fmtHours(v.ms).replace(/ /g, "\u00a0")}${v.manual ? " ajustées à la main" : dates}`
    : `${v.label} — aucun cours trouvé dans ton agenda. Indique le nombre d'heures pour voir les seuils.`;
  setHtml(els.absQuotas, `<div class="quota-foot"><p>${esc(basis)}</p>
    <button type="button" class="text-btn small" data-hours="">${v.ms ? "Ajuster" : "Indiquer"}</button></div>` + quotas(v.records, v.ms).map((q) => `
    <div class="quota ${q.level}">
      <p class="quota-head"><strong>Seuil ${q.limit} % <span>(${q.limit === 5 ? "non justifiées" : "total absences"})</span></strong>
        <strong class="quota-value">${fmtHours(q.ms)} / ${fmtHours(q.limitMs)}</strong></p>
      <span class="quota-bar" aria-hidden="true"><i data-css="width:${Math.min(100, q.percent / q.limit * 100).toFixed(1)}%"></i></span>
      <p class="quota-note"><span class="quota-level">${LEVELS[q.level]}${q.level === "over" ? "" : ` · reste ${fmtHours(q.leftMs)}`}</span>
        <small>${fmtPercent.format(q.percent)} % sur ${q.limit} % max</small></p>
    </div>`).join(""));
}

for (const radio of document.querySelectorAll('input[name="absView"]')) {
  radio.addEventListener("change", () => {
    if (radio.value === "custom" && !state.settings.customPeriod) { renderAbsences(); openHours(true); return; }
    absView = radio.value;
    renderAbsences();
  });
}

// ---------- Ajuster la période et ses heures ----------

let hoursFor = null;     // période en cours de réglage
let hoursEdited = false; // l'utilisateur a changé le nombre proposé

const autoHours = (m) => Math.round(m.auto.ms / 3_600_000);

function openHours(custom) {
  const v = absenceView();
  hoursFor = custom ? "custom" : v.period;
  const { from, to } = custom && v.period.id !== "custom" ? currentSemester(nowWall()) : v.period;
  els.periodFields.hidden = !custom;
  els.periodFrom.value = isoDay(from);
  els.periodTo.value = isoDay(addDays(to, -1));
  els.hoursTitle.textContent = custom ? "Période personnalisée" : `Heures du semestre ${v.period.n}`;
  hoursEdited = false;
  fillHours();
  els.hoursSheet.showModal();
}

function editedPeriod() {
  if (hoursFor !== "custom") return hoursFor;
  const from = parseDay(els.periodFrom.value), to = parseDay(els.periodTo.value);
  return from && to && from <= to ? { id: "custom", from, to: addDays(to, 1) } : null;
}

function fillHours() {
  const period = editedPeriod();
  els.hoursError.textContent = "";
  if (!period) { els.hoursInfo.textContent = "Choisis une date de début et une date de fin."; return; }
  const m = measure(period);
  els.hoursInfo.textContent = m.auto.ms
    ? `Ton agenda contient ${fmtDuration(m.auto.ms)} de cours, du ${fmtLong.format(m.auto.first)} au ${fmtLong.format(m.auto.last)}. Change ce nombre s'il manque des cours.`
    : "Ton agenda ne contient pas de cours sur cette période. Indique le nombre d'heures prévu.";
  if (!hoursEdited) els.hoursInput.value = m.manual ?? (autoHours(m) || "");
  els.hoursAuto.hidden = !m.manual;
}

async function saveHours(hours) {
  const period = editedPeriod();
  if (!period) { els.hoursError.textContent = "La date de fin doit suivre la date de début."; els.periodTo.focus(); return; }
  if (hours !== null && !validPeriodHours(hours)) {
    els.hoursError.textContent = `Indique un nombre d'heures entre 1 et ${MAX_PERIOD_HOURS}.`;
    els.hoursInput.focus();
    return;
  }
  // Le nombre proposé, laissé tel quel, reste un calcul automatique.
  const keep = hours !== null && hours !== autoHours(measure(period));
  if (period.id === "custom") absView = "custom";
  els.hoursSheet.close();
  await changeSettings((s) => {
    const { [period.id]: _, ...others } = s.periodHours ?? {};
    s.periodHours = keep ? { ...others, [period.id]: hours } : others;
    if (period.id === "custom") s.customPeriod = { from: els.periodFrom.value, to: els.periodTo.value };
  });
  renderAbsences();
}

els.absQuotas.addEventListener("click", (e) => { if (e.target.closest("[data-hours]")) openHours(absenceView().period.id === "custom"); });
els.hoursInput.addEventListener("input", () => { hoursEdited = true; });
for (const el of [els.periodFrom, els.periodTo]) el.addEventListener("change", fillHours);
els.hoursForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = els.hoursInput.value.trim();
  saveHours(/^\d+$/.test(text) ? Number(text) : NaN);
});
els.hoursAuto.addEventListener("click", () => saveHours(null));

// ---------- Ajouter une absence ----------

const absMode = () => document.querySelector('input[name="absMode"]:checked').value;
let absCourses = []; // cours proposés pour le jour choisi
let absAutoFree = false; // saisie libre choisie par l'application, faute de cours

/** Heures réelles d'un groupe de cours ; deux cours en même temps comptent une fois. */
const spanMs = (courses) => courseHours(courses, { from: -Infinity, to: Infinity }).ms;

/** Cours comptés par « Toute la journée » : ceux du premier agenda, sauf s'il n'en a pas ce jour-là. */
function wholeDay() {
  const mine = absCourses.filter((x) => x.c.cal.id === mainCal()?.id);
  return mine.length ? mine : absCourses;
}

function agendaRange() {
  const { first, last } = courseHours(state.courses, { from: -Infinity, to: Infinity });
  return first ? `ton agenda couvre du ${fmtLong.format(first)} au ${fmtLong.format(last)}` : "ton agenda ne contient aucun cours";
}

els.absAllDay.addEventListener("click", () => {
  const open = wholeDay().filter((x) => !x.already);
  const on = !open.every((x) => x.checked);
  for (const x of open) x.checked = on;
  for (const box of els.absCourseList.querySelectorAll("[data-i]:not(:disabled)")) box.checked = absCourses[Number(box.dataset.i)].checked;
  renderAbsSave();
});

function renderAbsCourses() {
  const day = parseDay(els.absDay.value);
  absCourses = (day ? state.byDay.get(dayKey(day)) ?? [] : []).filter((c) => !c.allDay)
    .map((c) => { const mark = absenceOf(c); return { c, mark, already: !!mark && isAbsence(mark), checked: false }; });
  els.absCoursesHint.textContent = !day ? "Choisis d'abord une date."
    : absCourses.length ? "Coche les cours manqués, ou choisis toute la journée." : `Aucun cours trouvé ce jour-là — ${agendaRange()}. Indique la durée manquée.`;
  // Jour sans cours : la saisie libre est la seule possible. Retour aux cours si le jour suivant en a.
  const empty = !!day && !absCourses.length;
  if (empty ? absMode() === "courses" : absAutoFree) {
    document.querySelector(`input[name="absMode"][value="${empty ? "free" : "courses"}"]`).checked = true;
    absAutoFree = empty;
  }
  setHtml(els.absCourseList, absCourses.map(({ c, mark, already }, i) => {
    const note = already ? " · déjà noté absent" : mark ? " · noté présent" : "";
    return `<li><label class="receive-item"><input type="checkbox" data-i="${i}" ${already ? "checked disabled" : ""}>
      <span class="row-text"><span>${esc(c.subject)}</span><small>${esc(`${fmtTime.format(c.s)} – ${fmtTime.format(c.e)}${c.cal.id !== mainCal()?.id ? ` · ${c.cal.name}` : ""}${note}`)}</small></span></label></li>`;
  }).join(""));
  renderAbsSave();
}

function renderAbsSave() {
  const free = absMode() === "free";
  const picked = absCourses.filter((x) => x.checked).map((x) => x.c), n = picked.length;
  const all = wholeDay(), open = all.filter((x) => !x.already);
  els.absAllDay.hidden = !all.length;
  els.absAllDay.disabled = !open.length;
  els.absAllDay.textContent = `Toute la journée (${fmtDuration(spanMs(all.map((x) => x.c)))})`;
  els.absAllDay.setAttribute("aria-pressed", String(!!open.length && open.every((x) => x.checked)));
  els.absCourses.hidden = free;
  els.absCoursesHint.hidden = free && !!absCourses.length;
  els.absFree.hidden = !free;
  els.absSave.disabled = !free && !n;
  els.absSave.textContent = !free && n ? `Ajouter ${n > 1 ? `${n} absences` : "l'absence"} (${fmtDuration(spanMs(picked))})` : "Ajouter l'absence";
  els.absError.textContent = "";
}

els.absAddBtn.addEventListener("click", () => {
  els.absForm.reset();
  absAutoFree = false;
  els.absDay.value = els.absDay.max = isoDay(nowWall());
  els.absSubjects.replaceChildren(...knownSubjects().map((s) => new Option(s.subject)));
  renderAbsCourses();
  els.absSheet.showModal();
});
els.absDay.addEventListener("change", renderAbsCourses);
for (const r of document.querySelectorAll('input[name="absMode"]')) r.addEventListener("change", () => { absAutoFree = false; renderAbsSave(); });
els.absCourseList.addEventListener("change", (e) => {
  const x = absCourses[Number(e.target.dataset.i)];
  if (x) { x.checked = e.target.checked; renderAbsSave(); }
});
els.absForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const fail = (msg, el) => { els.absError.textContent = msg; el.focus(); };
  const status = els.absJustified.checked ? "justified" : "unjustified";
  const day = parseDay(els.absDay.value);
  if (!day || day > nowWall()) return fail("Choisis une date passée ou celle d'aujourd'hui.", els.absDay);
  let count = 1;
  if (absMode() === "free") {
    const hours = parseHours(els.absHours.value);
    if (!hours) return fail(`Indique une durée jusqu'à ${MAX_MANUAL_HOURS} h, par exemple 2 ou 1,5.`, els.absHours);
    day.setHours(12); // seul le jour compte : midi évite de changer de date avec le fuseau
    const record = manualRecord({ id: uid(), start: toInstant(day), hours, subject: els.absFreeSubject.value, status });
    updateAbsences((list) => [...list, record]);
  } else {
    const chosen = absCourses.filter((x) => x.checked);
    if (!chosen.length) return;
    count = chosen.length;
    updateAbsences((list) => chosen.reduce((l, { c }) => setRecord(l, c, status, { s: toInstant(c.s), e: toInstant(c.e) }), list));
  }
  els.absSheet.close();
  toast(count > 1 ? `${count} absences ajoutées` : "Absence ajoutée");
});

// ---------------------------------------------------------------------------
// Onglets
// ---------------------------------------------------------------------------

const TABS = {
  schedule: [els.viewSchedule, els.dayTitle],
  homework: [els.viewHomework, els.hwTitle],
  absences: [els.viewAbsences, els.absTitle],
  campus: [els.viewCampus, els.campusTitle],
  settings: [els.viewSettings, els.settingsTitle],
};

function switchTab(tab) {
  if (state.tab === tab) return;
  state.tab = tab;
  for (const [name, [view]] of Object.entries(TABS)) view.hidden = name !== tab;
  if (tab === "settings") renderSettings();
  if (tab === "campus") { renderCampus(); refreshCampus(); }
  if (tab === "absences") renderAbsences();
  for (const t of document.querySelectorAll(".tab")) {
    if (t.dataset.tab === tab) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
  TABS[tab][1].focus({ preventScroll: true });
}

for (const t of document.querySelectorAll(".tab")) t.addEventListener("click", () => switchTab(t.dataset.tab));

// Barre du bas (mobile) : 4 onglets au plus, dont 2 au choix. La barre latérale montre tout.
const MAX_OPTIONAL_TABS = 2;
const mobileTabBoxes = [...document.querySelectorAll("[data-mobile-tab]")];

function renderTabbar() {
  const chosen = state.settings.mobileTabs ?? [];
  for (const box of mobileTabBoxes) {
    const on = chosen.includes(box.dataset.mobileTab);
    box.checked = on;
    box.disabled = !on && chosen.length >= MAX_OPTIONAL_TABS;
    document.querySelector(`.tab[data-tab="${box.dataset.mobileTab}"]`).classList.toggle("off-mobile", !on);
  }
  // L'onglet retiré de la barre du bas passe en haut à droite de l'emploi du temps.
  const hidden = mobileTabBoxes.map((b) => b.dataset.mobileTab).filter((t) => !chosen.includes(t));
  if (els.mirrorTabs.dataset.tabs === hidden.join()) return;
  els.mirrorTabs.dataset.tabs = hidden.join();
  els.mirrorTabs.replaceChildren(...hidden.map((name) => {
    const tab = document.querySelector(`.tab[data-tab="${name}"]`);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mirror-tab";
    btn.dataset.openTab = name;
    btn.append(...[tab.querySelector("svg"), tab.querySelector("span")].map((el) => el.cloneNode(true)));
    btn.addEventListener("click", () => switchTab(name));
    return btn;
  }));
}
for (const box of mobileTabBoxes) {
  box.addEventListener("change", () => changeSettings((s) => {
    s.mobileTabs = mobileTabBoxes.filter((b) => b.checked).map((b) => b.dataset.mobileTab).slice(0, MAX_OPTIONAL_TABS);
  }));
}
for (const btn of document.querySelectorAll("[data-open-tab]")) btn.addEventListener("click", () => switchTab(btn.dataset.openTab));

// ---------- Bouton Retour (Android, application web installée) ----------

const openDialogs = []; // dans l'ordre d'ouverture : la dernière est au-dessus
const dialogWatcher = new MutationObserver((changes) => {
  for (const { target } of changes) {
    const i = openDialogs.indexOf(target);
    if (target.open && i < 0) openDialogs.push(target);
    if (!target.open && i >= 0) openDialogs.splice(i, 1);
    if (!target.open && target.contains(els.toast)) document.body.append(els.toast);
  }
});
for (const d of document.querySelectorAll("dialog")) dialogWatcher.observe(d, { attributes: true, attributeFilter: ["open"] });

const backHandlers = {
  closeTop() {
    const top = openDialogs.filter((d) => d.open).pop();
    if (top) { top.close(""); return true; } // "" : jamais une confirmation
    if (state.picking) { setPicking(null); return true; }
    if (state.tab === "schedule" && isSearching()) { exitSearch(); els.searchInput.blur(); return true; }
    return false;
  },
  goHome() {
    if (els.app.hidden || state.tab === "schedule") return false;
    switchTab("schedule");
    return true;
  },
  warn: (left) => toast(`Appuie encore ${left} fois pour quitter`),
  quit() {},
};

if (isNative) {
  // Événement d'Android, sans passer par l'historique. Absent sur PC.
  if (/Android/.test(navigator.userAgent)) {
    const press = createBack({ ...backHandlers, quit: () => invoke("leave_app").catch(() => {}) });
    window.__TAURI__.app.onBackButtonPress(press).catch((err) => console.warn("Bouton Retour :", String(err)));
  }
} else if (isStandalone) {
  watchHistory(window, 2, backHandlers); // au 3e appui, le système ferme l'application
} else {
  // Dans un onglet, une seule étape : ne pas retenir quelqu'un qui veut revenir au site précédent.
  watchHistory(window, 1, { ...backHandlers, warn: () => history.back() });
}

// ---------------------------------------------------------------------------
// Campus (relevé publié par le site tous les deux jours : scripts/campus.mjs)
// ---------------------------------------------------------------------------

const isDateOnly = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "");
/** « 2027-02-15 » est une date locale, pas minuit UTC. */
const campusDate = (value) => (isDateOnly(value) ? new Date(`${value}T00:00:00`) : wall(value));

/** Événements : à venir, le plus proche d'abord. News : la plus récente d'abord. Ce qui vient de finir est grisé un jour. */
function campusItems(type) {
  const today = startOfDay(nowWall());
  const items = state.campus.items.filter((x) => x.type === type)
    .map((x) => ({ ...x, s: campusDate(x.start), e: campusDate(x.end ?? x.start), allDay: isDateOnly(x.start) }))
    .map((x) => ({ ...x, fresh: freshness(type, startOfDay(x.e), today) })).filter((x) => x.fresh);
  return type === "event"
    ? items.sort((a, b) => (a.fresh === "past") - (b.fresh === "past") || a.s - b.s)
    : items.sort((a, b) => b.s - a.s);
}

function campusWhen(x) {
  if (x.deadline) return `Avant le ${fmtDay.format(x.s)}`;
  if (!sameDay(x.s, x.e)) return `${fmtDay.format(x.s)} – ${fmtDay.format(x.e)}`;
  return x.allDay ? fmtDay.format(x.s) : `${fmtDay.format(x.s)} · ${fmtTime.format(x.s)} – ${fmtTime.format(x.e)}`;
}

function campusCard(x) {
  let alert = "";
  if (x.fresh === "past") {
    if (x.type === "event") alert = `<p class="campus-date">${x.deadline ? "Date limite passée" : "Terminé"}</p>`;
  } else if (x.deadline) {
    const days = Math.round((x.s - startOfDay(nowWall())) / DAY_MS);
    const left = days > 1 ? `J-${days}` : days === 1 ? "demain" : "aujourd'hui";
    alert = `<p class="campus-date campus-deadline">Date limite : ${left}</p>`;
  }
  const link = x.url
    ? `<button type="button" class="text-btn small" data-url="${esc(x.url)}" aria-label="${esc(`En savoir plus : ${x.title}, ${x.campus} (ouvre le navigateur)`)}">En savoir plus</button>` : "";
  return `<li class="card campus-card${x.fresh === "past" ? " past" : ""}">
    <div class="campus-day" aria-hidden="true"><strong>${x.s.getDate()}</strong><span>${esc(fmtMonthShort.format(x.s))}</span></div>
    <div class="campus-body">
      <h2>${esc(x.title)}</h2>
      <p class="campus-date">${esc(campusWhen(x))} · ${esc(x.campus)}</p>${alert}
      <p class="campus-summary">${esc(x.summary)}</p>
      ${link}
    </div></li>`;
}

function renderCampus() {
  els.campusName.textContent = state.campus.campus ?? "";
  const items = campusItems(state.campusFilter);
  if (!items.length) {
    setHtml(els.campusView, `<div class="empty-state">${ICON_CAL}<strong>${state.campusFilter === "event" ? "Aucun événement à venir" : "Aucune actualité"}</strong>
      <span>${state.campus.updatedAt ? "Les prochaines infos s'afficheront ici toutes seules." : "Les infos se chargent avec internet. Si rien n'arrive, rouvre cet onglet une fois connecté."}</span></div>`);
    return;
  }
  setHtml(els.campusView, `<ul class="campus-grid">${items.map(campusCard).join("")}</ul>
    <p class="footer muted">Sources : Université, IUT et EFS · infos relevées le ${esc(fmtDay.format(campusDate(state.campus.updatedAt)))}</p>`);
}

const CAMPUS_KEY = "meridian-campus"; // dernier relevé, pour le hors-ligne
try { useCampus(JSON.parse(localStorage.getItem(CAMPUS_KEY))); } catch {}

/** Garde le relevé le plus récent. */
function useCampus(data) {
  const fresh = readCampus(data);
  if (!fresh || fresh.updatedAt <= (state.campus.updatedAt ?? "")) return false;
  state.campus = fresh;
  return true;
}

/** À l'ouverture de l'onglet Campus ou à l'export, si le relevé a deux jours ou plus. Sans réseau, on garde le dernier. */
async function refreshCampus() {
  if (refreshCampus.busy || startOfDay(nowWall()) - campusDate(state.campus.updatedAt ?? "2000-01-01") < 2 * DAY_MS) return;
  refreshCampus.busy = true;
  try {
    const res = await fetch(isNative ? CAMPUS_URL : "campus-live.json", { cache: "no-cache", signal: AbortSignal.timeout(15_000) });
    const data = res.ok ? await res.json() : null;
    if (useCampus(data)) {
      try { localStorage.setItem(CAMPUS_KEY, JSON.stringify(state.campus)); } catch {}
      if (state.tab === "campus") renderCampus();
    }
  } catch {} finally { refreshCampus.busy = false; }
}

for (const radio of document.querySelectorAll('input[name="campusFilter"]')) {
  radio.addEventListener("change", () => { state.campusFilter = radio.value; crossfade(renderCampus); });
}

els.campusView.addEventListener("click", (e) => {
  const url = e.target.closest("[data-url]")?.dataset.url;
  if (url) openLink(url);
});

// ---------------------------------------------------------------------------
// Export .ics (devoirs à faire, + événements Campus en option)
// ---------------------------------------------------------------------------

function exportEvents(withCampus) {
  const events = [];
  let undated = 0;
  for (const h of state.homework) {
    if (h.done) continue;
    const due = dueCourse(h);
    if (!due) { undated++; continue; }
    events.push({
      id: `devoir-${h.id}`, title: `Devoir ${h.subject} : ${h.text.split("\n")[0]}`, description: h.text, location: due.location,
      start: due.allDay ? due.s : toInstant(due.s), end: !due.allDay ? toInstant(due.e) : due.session ? lastDay(due.s, due.e) : due.e, allDay: due.allDay, updatedAt: new Date(h.updatedAt ?? h.createdAt),
    });
  }
  if (withCampus) {
    for (const x of campusItems("event").filter((i) => i.fresh === "on")) {
      events.push({
        id: `campus-${x.id}`, title: x.deadline ? `Date limite : ${x.title}` : x.title, description: x.summary,
        location: x.campus, url: x.url, start: x.allDay ? x.s : toInstant(x.s), end: x.allDay ? x.e : toInstant(x.e), allDay: x.allDay,
      });
    }
  }
  return { events, undated };
}

async function exportIcs() {
  if (els.optExportCampus.checked) await refreshCampus();
  const { events, undated } = exportEvents(els.optExportCampus.checked);
  if (!events.length) {
    toast(undated ? "Tes devoirs n'ont pas encore de date : rien à exporter" : "Aucun devoir à exporter pour l'instant");
    return;
  }
  try {
    const saved = await invoke("export_ics", { content: buildIcs(events) });
    if (!saved) return; // enregistrement annulé
    const skipped = undated ? `\n${plural(undated, "devoir")} sans date non inclus.` : "";
    toast(`${plural(events.length, "événement")} exporté${events.length > 1 ? "s" : ""}${savedIn(saved)} : importe le fichier dans ton calendrier.${skipped}`);
  } catch (err) {
    toast(`Export impossible : ${err}`);
  }
}

for (const btn of document.querySelectorAll(".export-btn, [data-export-ics]")) btn.addEventListener("click", () => busy(btn, exportIcs));

// ---------------------------------------------------------------------------
// Recherche instantanée
// ---------------------------------------------------------------------------

let searchBuiltAt = 0;

function getIndex() {
  if (searchIndex && Date.now() - searchBuiltAt < 10 * 60_000) return searchIndex;
  const from = nowWall().getTime();
  const to = from + SEARCH_DAYS * DAY_MS;
  searchIndex = state.courses
    .filter((c) => c.e >= from && c.s <= to)
    .map((c) => ({ c, text: norm([c.subject, c.courseType, c.location, ...(c.details ?? []), c.cal.name].join(" ")) }));
  searchBuiltAt = Date.now();
  return searchIndex;
}

function loadRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").filter((x) => typeof x === "string"); }
  catch { return []; }
}

function saveRecent(q) {
  const query = q.trim();
  if (query.length < 2) return;
  const list = [query, ...loadRecent().filter((x) => norm(x) !== norm(query))].slice(0, RECENT_MAX);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch {}
}

const isSearching = () => !els.searchPanel.hidden;

function enterSearch() {
  if (isSearching()) return;
  els.viewSchedule.classList.add("searching");
  els.searchPanel.hidden = false;
  els.searchCancel.hidden = false;
  runSearch();
}

function exitSearch() {
  els.viewSchedule.classList.remove("searching");
  els.searchPanel.hidden = true;
  els.searchCancel.hidden = true;
  els.searchInput.value = "";
}

function runSearch() {
  const q = els.searchInput.value;
  const tokens = norm(q).split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    const recent = loadRecent();
    setHtml(els.searchPanel, recent.length
      ? `<div class="recent"><div class="recent-head"><h2>Recherches récentes</h2>
           <button type="button" class="text-btn small" data-clear-recent>Effacer</button></div>
         <div class="chip-list">${recent.map((r) => `<button type="button" class="chip" data-q="${esc(r)}">${esc(r)}</button>`).join("")}</div></div>`
      : `<p class="search-hint">Tape le nom d'une matière (ex. <strong>R3.10</strong>), une salle ou un enseignant : les cours des ${SEARCH_DAYS} prochains jours s'affichent.</p>`);
    return;
  }
  const results = getIndex().filter((r) => tokens.every((t) => r.text.includes(t))).slice(0, 100);
  if (!results.length) {
    setHtml(els.searchPanel, `<div class="empty-state"><strong>Aucun cours trouvé</strong><span>Rien ne correspond à « ${esc(q.trim())} » dans les ${SEARCH_DAYS} prochains jours.</span></div>`);
    announceSearch(0);
    return;
  }
  const groups = [];
  for (const { c } of results) {
    const k = dayKey(c.s);
    if (groups.at(-1)?.k !== k) groups.push({ k, d: c.s, list: [] });
    groups.at(-1).list.push(c);
  }
  setHtml(els.searchPanel, `<p class="search-count">${results.length} cours${results.length === 100 ? " (100 premiers)" : ""}</p>` +
    groups.map((g) => `<section class="result-day"><h2>${esc(sameDay(g.d, nowWall()) ? "Aujourd'hui" : fmtTitle.format(g.d))}</h2>
      <ul class="card result-list">${g.list.map((c) => `<li><button type="button" class="result" data-key="${esc(c.key)}" data-css="--c:${courseColor(c)}">
        <span class="result-time">${c.allDay ? "Journée" : `${fmtTime.format(c.s)}<small>${fmtTime.format(c.e)}</small>`}</span>
        <span class="result-body"><span class="result-title">${esc(c.subject)}${c.courseType ? ` · ${esc(c.courseType)}` : ""}</span>
        ${c.location ? `<span class="result-meta">${esc(c.location)}</span>` : ""}</span></button></li>`).join("")}</ul></section>`).join(""));
  announceSearch(results.length);
}

function announceSearch(n) {
  clearTimeout(announceSearch.t);
  announceSearch.t = setTimeout(() => announce(n ? `${n} cours trouvé${n > 1 ? "s" : ""}` : "Aucun cours trouvé"), 700);
}

let searchTimer = 0;
// Pas à la simple arrivée du focus : avec Tab, on doit pouvoir passer aux jours et aux cours.
els.searchInput.addEventListener("click", enterSearch);
els.searchInput.addEventListener("input", () => {
  enterSearch();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 100); // anti-rebond léger
});
els.searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); saveRecent(els.searchInput.value); els.searchInput.blur(); }
  else if (e.key === "Escape") { e.preventDefault(); exitSearch(); els.searchInput.blur(); }
});
els.searchCancel.addEventListener("click", () => { exitSearch(); els.dayTitle.focus(); });

els.searchPanel.addEventListener("click", (e) => {
  if (e.target.closest("[data-clear-recent]")) {
    try { localStorage.removeItem(RECENT_KEY); } catch {}
    runSearch();
    els.searchInput.focus();
    return;
  }
  const chip = e.target.closest("[data-q]");
  if (chip) { els.searchInput.value = chip.dataset.q; runSearch(); els.searchInput.focus(); return; }
  const result = e.target.closest(".result");
  if (!result) return;
  const c = state.byKey.get(result.dataset.key);
  saveRecent(els.searchInput.value);
  exitSearch();
  if (!c) return;
  select(c.s);
  const card = els.dayView.querySelector(`[data-key="${CSS.escape(c.key)}"]`);
  if (card) {
    card.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    card.classList.add("flash");
    card.focus({ preventScroll: true });
  }
});

// ---------------------------------------------------------------------------
// Thème & réglages (mise à jour optimiste)
// ---------------------------------------------------------------------------

function applyTheme(theme) {
  document.querySelector('meta[name="color-scheme"]').content = theme;
  document.documentElement.classList.toggle("light", theme === "light");
  try { localStorage.setItem("mze-theme", theme); } catch {}
  for (const r of document.querySelectorAll('input[name="theme"]')) r.checked = r.value === theme;
}

/** Animations : suivent le système tant que l'utilisateur n'a rien choisi (`null`). */
function applyMotion(choice) {
  const on = choice ?? !SYSTEM_REDUCED.matches;
  document.documentElement.classList.toggle("no-motion", !on);
  try {
    if (choice == null) localStorage.removeItem(MOTION_KEY);
    else localStorage.setItem(MOTION_KEY, on ? "on" : "off");
  } catch {}
  els.optAnimations.checked = on;
  els.animationsHint.textContent = choice == null && !on
    ? "Désactivées car ton appareil les réduit. Tu peux les activer ici."
    : "Transitions et effets de l'interface";
}
SYSTEM_REDUCED.addEventListener("change", () => applyMotion(state.settings.animations));

/** Applique un changement de réglages tout de suite, l'enregistre ensuite. */
async function changeSettings(fn) {
  const previous = structuredClone(state.settings);
  fn(state.settings);
  const edit = ++edits;
  applyTheme(state.settings.theme);
  applyMotion(state.settings.animations);
  rebuild();
  render();
  renderSettings();
  try {
    const saved = await invoke("save_settings", { settings: state.settings, base: previous });
    if (edit === edits) state.settings = saved;
    autoBackup.schedule();
  } catch (err) {
    if (edit === edits) {
      state.settings = previous;
      applyTheme(previous.theme);
      applyMotion(previous.animations);
      rebuild();
      render();
      renderSettings();
    }
    toast(`Réglage non enregistré : ${err}`);
  }
}

function renderSettings() {
  const cals = state.settings.calendars;
  setHtml(els.calList, cals.map((cal) => {
    const at = cacheOf(cal.id)?.fetchedAt;
    const err = state.errors.get(cal.id);
    const badge = err ? `<span class="cal-alert">${isNetworkError(err) ? "Hors ligne" : isBlocked(cal) ? "Web" : "Erreur"}</span>` : "";
    const reason = isBlocked(cal) ? "Mise à jour bloquée sur le web." : isNetworkError(err) ? "Serveur injoignable." : err?.split("\n")[0];
    const sub = err ? `${reason}${at ? ` Données de ${fmtSync(new Date(at))}.` : ""}` : fromFile(cal) ? (at ? `Fichier importé ${fmtSync(new Date(at))}` : "Fichier à importer de nouveau") : at && cacheOf(cal.id).fromBackup ? `Repris de ta sauvegarde, ${fmtSync(new Date(at))}` : at ? `Mis à jour ${fmtSync(new Date(at))}` : "Jamais synchronisé";
    return `<li class="cal-row" data-css="--c:${esc(cal.color)}">
      <span class="cal-dot" aria-hidden="true"></span>
      <span class="row-text"><span>${esc(cal.name)}</span><small>${esc(sub)}</small></span>${badge}
      <input type="checkbox" class="switch" role="switch" data-cal-toggle="${esc(cal.id)}" ${cal.visible ? "checked" : ""}
             aria-label="${esc(`Afficher l'agenda ${cal.name}`)}">
      <button type="button" class="icon-btn small" data-cal-edit="${esc(cal.id)}" aria-label="${esc(`Modifier l'agenda ${cal.name}`)}">${ICON_EDIT}</button>
    </li>`;
  }).join(""));
  els.optHidePast.checked = state.settings.hidePast;
  els.optShowWeekend.checked = state.settings.showWeekend;
  els.optLowData.checked = state.settings.lowData;
  els.optFixTimes.checked = state.settings.fixTimes;
  els.optCrashReports.checked = state.settings.crashReports;
  renderAutoBackup();
  for (const r of document.querySelectorAll('input[name="timezone"]')) r.checked = r.value === state.settings.timezone;
  for (const r of document.querySelectorAll('input[name="theme"]')) r.checked = r.value === state.settings.theme;
  renderStatus();
}


for (const radio of document.querySelectorAll('input[name="theme"]')) {
  radio.addEventListener("change", () => crossfade(() => { changeSettings((s) => { s.theme = radio.value; }); }));
}

for (const [el, key] of [[els.optHidePast, "hidePast"], [els.optShowWeekend, "showWeekend"], [els.optLowData, "lowData"], [els.optAnimations, "animations"], [els.optCrashReports, "crashReports"], [els.optAutoBackup, "autoBackup"]]) {
  el.addEventListener("change", () => changeSettings((s) => { s[key] = el.checked; }));
}

els.optFixTimes.addEventListener("change", async () => {
  await changeSettings((s) => { s.fixTimes = els.optFixTimes.checked; });
  // Un cache d'une ancienne version ne contient pas encore les horaires de la description.
  if (state.settings.fixTimes) refresh();
});

for (const radio of document.querySelectorAll('input[name="timezone"]')) {
  radio.addEventListener("change", () => {
    const onToday = sameDay(state.selected, nowWall());
    changeSettings((s) => { s.timezone = radio.value; });
    lastToday = startOfDay(nowWall());
    if (onToday) state.selected = lastToday;
    render();
    renderCampus();
  });
}

els.calList.addEventListener("change", (e) => {
  const id = e.target.dataset?.calToggle;
  if (!id) return;
  const visible = e.target.checked;
  changeSettings((s) => { const cal = s.calendars.find((c) => c.id === id); if (cal) cal.visible = visible; });
  document.querySelector(`[data-cal-toggle="${CSS.escape(id)}"]`)?.focus();
});

els.calList.addEventListener("click", (e) => {
  const id = e.target.closest("[data-cal-edit]")?.dataset.calEdit;
  if (id) openCalEditor(state.settings.calendars.find((c) => c.id === id));
});

els.addCalBtn.addEventListener("click", () => openCalEditor(null));

// ---------- Éditeur d'agenda ----------

function openCalEditor(cal) {
  state.editing = cal ?? null;
  const used = new Set(state.settings.calendars.map((c) => c.color));
  const color = cal?.color ?? (CAL_COLORS.find(([c]) => !used.has(c)) ?? CAL_COLORS[0])[0];
  els.calEditorTitle.textContent = cal ? "Modifier l'agenda" : "Emploi du temps d'un ami";
  els.calSave.textContent = cal ? "Enregistrer" : "Ajouter";
  els.calName.value = cal?.name ?? "";
  els.calUrl.value = isFileUrl(cal?.url) ? "" : cal?.url ?? "";
  els.calError.textContent = "";
  els.calDownload.hidden = true;
  pickedIcs = null;
  els.calFile.textContent = isFileUrl(cal?.url) ? `Fichier actuel : ${cal.url.slice(FILE_URL.length)}` : "";
  els.calDelete.hidden = !cal;
  setHtml(els.calColors, CAL_COLORS.map(([c, label]) => `<label class="swatch" data-css="--c:${c}">
      <input type="radio" name="calColor" value="${c}" ${c === color ? "checked" : ""} aria-label="${label}"><span aria-hidden="true"></span></label>`).join(""));
  els.calEditor.showModal();
  (cal ? els.calName : els.calUrl).focus();
}

els.calForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const editing = state.editing;
  const url = els.calUrl.value.trim() || pickedIcs?.url || (isFileUrl(editing?.url) ? editing.url : "");
  els.calError.textContent = "";
  els.calDownload.hidden = true;
  if (!url) { els.calError.textContent = "Colle le lien .ics de cet agenda."; els.calUrl.focus(); return; }
  if (state.syncing) { els.calError.textContent = "Synchronisation en cours, réessaie dans un instant."; return; }
  const draft = {
    id: editing?.id ?? uid(),
    name: els.calName.value.trim() || (state.settings.calendars.length ? `Agenda ${state.settings.calendars.length + 1}` : "Mon emploi du temps"),
    color: els.calForm.querySelector('input[name="calColor"]:checked')?.value ?? CAL_COLORS[0][0],
    url,
    visible: editing?.visible ?? true,
  };

  els.calSave.disabled = true;
  const label = els.calSave.textContent;
  els.calSave.textContent = "Vérification…";
  try {
    if (pickedIcs && url === pickedIcs.url) {
      try { state.cache.calendars[draft.id] = await invoke("import_ics", { id: draft.id, ...pickedIcs }); }
      catch (err) { els.calError.textContent = String(err); return; }
      state.errors.delete(draft.id);
    } else if (!editing || editing.url.trim() !== url) {
      const failures = await syncCalendars([draft]);
      if (failures.length) { els.calError.textContent = failures[0][1]; els.calDownload.hidden = !isWeb; return; }
    }
    const previous = structuredClone(state.settings);
    const next = structuredClone(state.settings);
    next.calendars = editing ? next.calendars.map((c) => (c.id === draft.id ? draft : c)) : [...next.calendars, draft];
    try {
      edits++;
      state.settings = await invoke("save_settings", { settings: next, base: previous });
      autoBackup.schedule();
    } catch (err) {
      state.settings = previous;
      els.calError.textContent = String(err);
      return;
    }
    rebuild();
    render();
    renderSettings();
    els.calEditor.close();
    toast(editing ? "Agenda modifié" : `Agenda « ${draft.name} » ajouté`);
  } finally {
    els.calSave.disabled = false;
    els.calSave.textContent = label;
  }
});

els.calDelete.addEventListener("click", async () => {
  const cal = state.editing;
  if (!cal) return;
  if (state.syncing) { els.calError.textContent = "Synchronisation en cours, réessaie dans un instant."; return; }
  if (state.settings.calendars.length === 1) {
    els.calError.textContent = "Garde au moins un agenda. Pour tout effacer, utilise « Réinitialiser mes données ».";
    return;
  }
  const ok = await confirmDialog(`Supprimer « ${cal.name} » ?`, "Son lien et son cache seront effacés de cet appareil.", "Supprimer");
  if (!ok) return;
  els.calEditor.close();
  delete state.cache.calendars[cal.id];
  state.errors.delete(cal.id);
  await changeSettings((s) => { s.calendars = s.calendars.filter((c) => c.id !== cal.id); });
  toast("Agenda supprimé");
});

// ---------- Version web : fichier .ics quand l'établissement bloque les navigateurs ----------

let pickedIcs = null; // { url: "local:nom.ics", bytes }
let icsTarget = "";

for (const btn of document.querySelectorAll("[data-ics-import]")) {
  btn.addEventListener("click", () => { icsTarget = btn.dataset.icsImport; els.icsFile.click(); });
}

// Boutons de l'écran vide et du bandeau, redessinés à chaque rendu.
let icsFor = ""; // identifiant de l'agenda à remplir
document.addEventListener("click", (e) => {
  const button = e.target.closest?.("[data-ics-for], [data-ics-download]");
  if (!button) return;
  const cal = state.settings.calendars.find((c) => c.id === (button.dataset.icsFor ?? button.dataset.icsDownload));
  if (!cal) return;
  if (button.dataset.icsDownload) { openLink(cal.url.replace(/^webcal:/i, "https:")); return; }
  icsTarget = "calendar";
  icsFor = cal.id;
  els.icsFile.click();
});

/** Remplit un agenda depuis un fichier. Son lien reste : il servira dans l'application Android ou Windows. */
async function fillCalendar(id, picked) {
  if (state.syncing) { toast("Synchronisation en cours, réessaie dans un instant."); return; }
  try { state.cache.calendars[id] = await invoke("import_ics", { id, ...picked }); }
  catch (err) { toast(String(err)); return; }
  state.errors.delete(id);
  rebuild();
  render();
  toast("Emploi du temps importé");
}

els.icsFile.addEventListener("change", async () => {
  const file = els.icsFile.files[0];
  els.icsFile.value = "";
  if (!file) return;
  const picked = { url: FILE_URL + (file.name || "agenda.ics").slice(0, 100), bytes: new Uint8Array(await file.arrayBuffer()) };
  if (icsTarget === "calendar") { await fillCalendar(icsFor, picked); return; }
  if (icsTarget === "editor") {
    pickedIcs = picked;
    els.calUrl.value = "";
    els.calError.textContent = "";
    els.calFile.textContent = `Fichier choisi : ${file.name}`;
    return;
  }
  els.onboardingError.textContent = "";
  const settings = { ...state.settings, calendars: [{ id: "main", name: "Mon emploi du temps", color: CAL_COLORS[0][0], url: picked.url, visible: true }] };
  try {
    const entry = await invoke("import_ics", { id: "main", ...picked });
    state.settings = await invoke("save_settings", { settings });
    state.cache.calendars.main = entry;
  } catch (err) { showOnboarding(String(err)); return; }
  state.errors.clear();
  state.selected = startOfDay(nowWall());
  rebuild();
  showApp();
  startTimers();
});

for (const [btn, input] of [[els.onboardingDownload, els.onboardingUrl], [els.calDownload, els.calUrl]]) {
  btn.addEventListener("click", () => openLink(input.value.trim().replace(/^webcal:/i, "https:")));
}

async function openLink(url) {
  try { await invoke("open_link", { url }); } catch (err) { toast(`Impossible d'ouvrir le lien : ${err}`); }
}

els.reportIssue.addEventListener("click", () => openLink(ISSUES_URL));
els.privacyLink.addEventListener("click", () => openLink(isNative ? PRIVACY_URL : new URL("privacy.html", location.href).href));

// ---------- Rapports d'erreur anonymes ----------

const crashes = []; // erreurs nettoyées depuis l'ouverture, pour le diagnostic
let crashActive = false; // vrai seulement si l'application a été compilée avec un DSN
let settingsLoaded = false; // avant, le choix de l'utilisateur n'est pas connu
const identity = { version: VERSION, system: systemName(navigator.userAgent), edition: isNative ? "application" : "web" };

/** Textes de l'utilisateur : aucun ne doit figurer dans un rapport. */
const personalTexts = () => [
  ...state.settings.calendars.flatMap((c) => [c.name, c.url]),
  ...state.courses.flatMap((c) => [c.subject, c.location, ...(c.details ?? [])]),
  ...state.homework.flatMap((h) => [h.subject, h.text]),
  ...state.absences.flatMap((r) => [r.subject, r.reason]),
];

function recordCrash(error) {
  if (!(error instanceof Error) || crashes.length >= MAX_REPORTS) return;
  try {
    const event = beforeSend(makeEvent(error, identity), personalTexts());
    if (!event) return;
    const same = (e) => JSON.stringify(e.exception) === JSON.stringify(event.exception);
    if (crashes.some(same)) return;
    crashes.push(event);
    if (crashActive && settingsLoaded && state.settings.crashReports) invoke("send_report", { event }).catch(() => {});
  } catch {} // un rapport ne doit jamais provoquer une autre erreur
}
window.addEventListener("error", (e) => recordCrash(e.error));
window.addEventListener("unhandledrejection", (e) => recordCrash(e.reason));

async function startCrashReports() {
  settingsLoaded = true;
  try { crashActive = await invoke("crash_reports_available"); } catch {}
  els.crashRow.hidden = !crashActive;
  if (crashActive) els.networkInfo.textContent = "Sans compte, sans pub, sans statistiques. L'application se connecte aux adresses de tes agendas et au site de Meridian (infos Campus), et peut envoyer les rapports d'erreur ci-dessous.";
  try {
    const location = await invoke("take_crash"); // arrêt brutal du moteur Rust la fois précédente
    if (location) recordCrash(Object.assign(new Error(location), { name: "RustPanic", stack: "" }));
  } catch {}
}

els.copyDiagnostic.addEventListener("click", async () => {
  const text = reportText({
    ...identity,
    screen: `${innerWidth}×${innerHeight} (×${Math.round(devicePixelRatio * 100) / 100})`,
    language: navigator.language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    settings: state.settings,
    counts: { calendars: state.settings.calendars.length, courses: state.courses.length, homework: state.homework.length, absences: state.absences.length },
    sync: `${syncState(state.settings.calendars).kind}, ${state.errors.size} agenda(s) en erreur`,
    errors: crashes,
  });
  toast((await copyText(text)) ? "Rapport copié. Il ne contient ni lien, ni cours, ni devoir." : "Copie impossible sur cet appareil");
});

// ---------- Version web : installation ----------

const INSTALL_KEY = "mze-install-dismissed";
let installDismissed = false;
try { installDismissed = localStorage.getItem(INSTALL_KEY) === "1"; } catch {}

/** Le bandeau disparaît après un refus ; la ligne « Installer » reste dans Réglages. */
function renderInstall() {
  const available = isWeb && !isStandalone && (isIos || !!install.prompt);
  for (const el of document.querySelectorAll("[data-install-group]")) el.hidden = !available;
  els.installBanner.hidden = !available || installDismissed;
  document.documentElement.classList.toggle("has-install", !els.installBanner.hidden);
}
function dismissInstall() {
  installDismissed = true;
  try { localStorage.setItem(INSTALL_KEY, "1"); } catch {}
  renderInstall();
}
if (isIos) {
  const iPad = !/iPhone|iPod/.test(navigator.userAgent);
  els.installTitle.textContent = iPad ? "Installer sur iPad" : "Installer sur iPhone";
  els.installWhere.textContent = iPad ? "en haut à droite de Safari" : "dans la barre de Safari";
  document.documentElement.classList.add("ios");
  els.installSheet.classList.toggle("ipad", iPad);
}
install.onchange = renderInstall;
renderInstall();
els.installClose.addEventListener("click", dismissInstall);
window.addEventListener("appinstalled", () => { install.prompt = null; dismissInstall(); toast("Application installée"); });
for (const btn of document.querySelectorAll("[data-install]")) {
  btn.addEventListener("click", async () => {
    if (isIos) { els.installSheet.showModal(); return; }
    const prompt = install.prompt;
    if (!prompt) return;
    install.prompt = null; // le navigateur n'accepte qu'un affichage par événement
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {}
    dismissInstall(); // accepté ou refusé : ne plus insister
  });
}

// ---------- Confirmation & réinitialisation ----------

function confirmDialog(title, text, okLabel) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmOk.textContent = okLabel;
  els.confirmDialog.returnValue = "";
  els.confirmDialog.showModal();
  return new Promise((resolve) => {
    els.confirmDialog.addEventListener("close", () => resolve(els.confirmDialog.returnValue === "ok"), { once: true });
  });
}

els.resetBtn.addEventListener("click", async () => {
  const ok = await confirmDialog(
    "Réinitialiser mes données ?",
    "Tes agendas, le cache de l'emploi du temps, tes devoirs, tes absences et tes réglages seront supprimés de cet appareil. Cette action est définitive."
      + (lastAutoBackup() ? " Le fichier de sauvegarde automatique reste en place, puis sera remplacé à ton prochain ajout : copie-le ailleurs si tu veux le garder." : ""),
    "Tout effacer",
  );
  if (!ok) return;
  if (state.syncing) { toast("Synchronisation en cours, réessaie dans un instant."); return; }
  try {
    state.syncing = true; // plus rien ne doit réécrire de données pendant l'effacement
    autoBackup.cancel();
    await autoBackup.flush();
    await invoke("reset_data");
    for (const k of ["mze-theme", RECENT_KEY, VIEW_KEY, MOTION_KEY, INSTALL_KEY, AUTO_BACKUP_KEY, NOTICE_KEY]) { try { localStorage.removeItem(k); } catch {} }
    location.reload();
  } catch (err) {
    state.syncing = false;
    toast(`Réinitialisation impossible : ${err}`);
  }
});

// ---------------------------------------------------------------------------
// Onboarding (optimiste : on montre tout de suite l'app avec des squelettes)
// ---------------------------------------------------------------------------

function showApp() {
  els.onboarding.hidden = true;
  els.app.hidden = false;
  render();
}

function showOnboarding(error = "") {
  els.app.hidden = true;
  els.onboarding.hidden = false;
  els.onboardingError.textContent = error;
}

els.onboardingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = els.onboardingUrl.value.trim();
  els.onboardingError.textContent = "";
  els.onboardingDownload.hidden = true;
  if (!url) { els.onboardingError.textContent = "Colle d'abord le lien de ton calendrier."; els.onboardingUrl.focus(); return; }
  if (!/^(https?|webcal):\/\/\S+$/i.test(url)) {
    els.onboardingError.textContent = "Lien invalide : il doit commencer par https://";
    els.onboardingUrl.focus();
    return;
  }
  const draft = { id: "main", name: "Mon emploi du temps", color: CAL_COLORS[0][0], url, visible: true };
  state.settings.calendars = [draft];
  state.selected = startOfDay(nowWall());
  showApp();
  const failures = await syncCalendars([draft]);
  if (failures.length) {
    state.settings.calendars = [];
    rebuild();
    showOnboarding(failures[0][1]);
    els.onboardingDownload.hidden = !isWeb;
    els.onboardingUrl.focus();
    return;
  }
  try {
    state.settings = await invoke("save_settings", { settings: state.settings });
  } catch (err) {
    showOnboarding(String(err));
    return;
  }
  autoBackup.schedule();
  rebuild();
  render();
  startTimers();
  announce("Emploi du temps chargé");
});

els.helpBtn.addEventListener("click", () => els.help.showModal());
for (const place of document.querySelectorAll("[data-ade-tuto]")) place.append(els.adeTuto.content.cloneNode(true));

// ---------- Scanner le QR code d'un agenda ----------

let qr = null;          // qr-scan.js, chargé au premier scan : le décodeur est lourd
const loadQr = async () => { qr ??= await import("./qr-scan.js"); };
let scanFor = "";       // "onboarding" ou "editor" : champ à remplir
let scanStop = null;    // coupe l'appareil photo

/** Remplit le champ ; rien n'est contacté avant que l'utilisateur valide. */
function useQr(text) {
  const url = qr.agendaFromQr(text);
  const [input, error, submit] = scanFor === "editor" ? [els.calUrl, els.calError, els.calSave] : [els.onboardingUrl, els.onboardingError, els.onboardingSubmit];
  input.value = url;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  error.textContent = "";
  els.scanSheet.close();
  submit.focus();
  announce(`Lien reconnu, touche ${submit.textContent.trim()}`);
  if (scanFor === "onboarding") toast("Lien reconnu. Touche Continuer.");
}

for (const btn of document.querySelectorAll("[data-scan]")) {
  btn.addEventListener("click", async () => {
    scanFor = btn.dataset.scan;
    els.scanStatus.textContent = "Place le QR code d'ADE dans le cadre.";
    els.scanVideo.hidden = false;
    els.scanSheet.showModal();
    const stop = scanStop = new AbortController();
    try {
      await loadQr();
      await qr.scanCamera(els.scanVideo, (text) => {
        try { useQr(text); return true; } catch (err) { els.scanStatus.textContent = err.message; return false; }
      }, stop.signal);
    } catch (err) {
      if (stop.signal.aborted) return;
      els.scanVideo.hidden = true;
      els.scanStatus.textContent = err.message;
    }
  });
}
const stopScan = () => { scanStop?.abort(); scanStop = null; };
els.scanSheet.addEventListener("close", stopScan);
document.addEventListener("visibilitychange", () => { if (document.hidden && scanStop && els.scanVideo.srcObject) els.scanSheet.close(); });

for (const btn of document.querySelectorAll("[data-scan-image]")) {
  btn.addEventListener("click", () => { scanFor = btn.dataset.scanImage || scanFor; els.qrFile.click(); });
}
els.qrFile.addEventListener("change", async () => {
  const file = els.qrFile.files[0];
  els.qrFile.value = "";
  if (!file) return;
  let message;
  try {
    await loadQr();
    const text = await qr.readQrFile(file).catch(() => { throw new Error("Cette image ne peut pas être lue. Essaie une capture d'écran en PNG ou JPEG."); });
    if (!text) throw new Error("Aucun QR code trouvé dans cette image. Recadre-la autour du QR code.");
    useQr(text);
    return;
  } catch (err) { message = err.message; }
  (els.scanSheet.open ? els.scanStatus : scanFor === "editor" ? els.calError : els.onboardingError).textContent = message;
});

// Fermeture par clic extérieur là où `closedby` n'est pas supporté.
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
  }
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

els.weekDays.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-day]");
  if (btn) select(new Date(Number(btn.dataset.day)));
});
els.prevWeek.addEventListener("click", () => select(addDays(startOfWeek(state.selected), -7), { announceDay: true }));
els.nextWeek.addEventListener("click", () => select(addDays(startOfWeek(state.selected), 7), { announceDay: true }));
function setMode(mode) {
  state.mode = mode === "day" ? "day" : "week";
  try { localStorage.setItem(VIEW_KEY, state.mode); } catch {}
  for (const r of document.querySelectorAll('input[name="scheduleMode"]')) r.checked = r.value === state.mode;
}
for (const r of document.querySelectorAll('input[name="scheduleMode"]')) {
  r.addEventListener("change", () => crossfade(() => { setMode(r.value); select(state.selected, { announceDay: true }); }));
}
// En-tête d'un jour de la grille : ouvre ce jour en vue Jour.
els.dayView.addEventListener("click", (e) => {
  const head = e.target.closest("[data-open-day]");
  if (!head) return;
  setMode("day");
  select(new Date(Number(head.dataset.openDay)), { announceDay: true });
  els.dayTitle.focus({ preventScroll: true });
});
DESKTOP.addEventListener("change", () => { if (!els.app.hidden) render(); });

els.todayBtn.addEventListener("click", () => { select(nowWall(), { announceDay: true }); els.dayTitle.focus({ preventScroll: true }); });
els.refreshBtn.addEventListener("click", () => refresh({ manual: true }));

/** Jour suivant/précédent, en sautant les week-ends vides (sauf option « tous les jours »). */
function step(dir) {
  if (weekMode()) { select(addDays(startOfWeek(state.selected), dir * 7), { announceDay: true }); return; }
  let d = addDays(state.selected, dir);
  if (!state.settings.showWeekend) {
    while ((d.getDay() === 0 || d.getDay() === 6) && !state.byDay.has(dayKey(d))) d = addDays(d, dir);
  }
  select(d, { announceDay: true });
}

const anyDialogOpen = () => !!document.querySelector("dialog[open]");

document.addEventListener("keydown", (e) => {
  if (els.app.hidden || anyDialogOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target instanceof Element && e.target.matches("input, textarea")) return;
  if (e.key === "/") { e.preventDefault(); switchTab("schedule"); els.searchInput.focus(); enterSearch(); return; }
  if (state.tab !== "schedule" || isSearching()) return;
  if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
  else if (e.key.toLowerCase() === "t") select(nowWall(), { announceDay: true });
});

// ---------- Cartes de cours : toucher = fiche, appui long = copier / partager ----------
{
  let press = null;
  const cancel = () => {
    if (!press) return;
    clearTimeout(press.timer);
    press.card.classList.remove("pressing");
    if (!press.fired) press = null;
  };
  const fire = (card) => {
    const c = state.byKey.get(card.dataset.key);
    if (!c) return;
    navigator.vibrate?.(15);
    shareOrCopy(c);
  };

  els.dayView.addEventListener("pointerdown", (e) => {
    const card = e.target.closest(".course, .wk-event");
    if (!card || e.button > 0) return;
    press = { card, x: e.clientX, y: e.clientY, fired: false };
    card.classList.add("pressing");
    press.timer = setTimeout(() => { press.fired = true; card.classList.remove("pressing"); fire(card); }, LONG_PRESS_MS);
  });
  els.dayView.addEventListener("pointermove", (e) => {
    if (press && !press.fired && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) els.dayView.addEventListener(type, cancel);
  // Clic droit (souris) ou appui long natif : même action, sans menu du système.
  els.dayView.addEventListener("contextmenu", (e) => {
    const card = e.target.closest(".course, .wk-event");
    if (!card) return;
    e.preventDefault();
    if (press?.fired) return;
    if (press) clearTimeout(press.timer);
    press = { card, fired: true };
    fire(card);
  });
  els.dayView.addEventListener("click", (e) => {
    const card = e.target.closest(".course, .wk-event");
    if (!card) return;
    if (press?.fired) { press = null; e.preventDefault(); return; }
    press = null;
    const c = state.byKey.get(card.dataset.key);
    if (c) openCourse(c);
  });
}

// ---------- Gestes : glisser = changer de jour ; tirer vers le bas = actualiser ----------
{
  let x0 = 0, y0 = 0, pulling = false;
  const PULL = 70;
  els.dayView.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    x0 = t.clientX; y0 = t.clientY;
    pulling = window.scrollY <= 0 && !state.syncing;
  }, { passive: true });
  els.dayView.addEventListener("touchmove", (e) => {
    if (!pulling) return;
    const t = e.touches[0];
    const dy = t.clientY - y0;
    if (Math.abs(t.clientX - x0) > Math.abs(dy)) { els.ptr.style.height = "0"; return; }
    els.ptr.style.height = `${Math.min(Math.max(dy, 0), PULL) * 0.7}px`;
    els.ptr.classList.toggle("ready", dy > PULL);
  }, { passive: true });
  els.dayView.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - x0;
    const dy = t.clientY - y0;
    els.ptr.style.height = "0";
    els.ptr.classList.remove("ready");
    if (pulling && dy > PULL && Math.abs(dy) > Math.abs(dx)) { refresh({ manual: true }); return; }
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }, { passive: true });
}

// ---------------------------------------------------------------------------
// Démarrage : cache d'abord, réseau ensuite
// ---------------------------------------------------------------------------

// Écran de lancement : reste affiché au moins un court instant pour éviter un flash.
const SPLASH_MIN_MS = reducedMotion() ? 0 : 700;
const bootStart = performance.now();

async function hideSplash() {
  const wait = SPLASH_MIN_MS - (performance.now() - bootStart);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  document.documentElement.classList.add("ready");
  els.splash.classList.add("leaving");
  els.splash.addEventListener("transitionend", () => els.splash.remove(), { once: true });
  setTimeout(() => els.splash.remove(), 600); // filet de sécurité
}

let lastToday = startOfDay(nowWall());
/** Minuit est passé : la vue suit, et tout ce qui dépend de la date est redessiné. */
function followToday() {
  const today = startOfDay(nowWall());
  if (sameDay(today, lastToday)) return false;
  state.selected = followDay(state.selected, lastToday, today);
  lastToday = today;
  return true;
}

let timersStarted = false;
function startTimers() {
  if (timersStarted) return;
  timersStarted = true;
  // Indicateur « en cours » + rafraîchissement automatique.
  setInterval(() => {
    if (document.hidden) return; // rien en arrière-plan : tout est rattrapé au retour
    if (document.querySelector(".pressing")) return;
    if (followToday()) render();
    else if (weekMode() || sameDay(state.selected, nowWall())) renderDay();
    renderStatus(); // « données anciennes » peut apparaître avec le temps
    if (shouldAutoRefresh()) refresh();
  }, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    followToday();
    render();
    if (shouldAutoRefresh()) refresh();
  });
}

let pendingLinks = null; // lien meridian:// qui a lancé l'application

/** Une lecture ratée n'est jamais traitée comme « aucune donnée » : le prochain enregistrement effacerait tout. */
async function readStore() {
  for (let attempt = 1; ; attempt++) {
    try {
      const settings = await invoke("load_settings");
      const homework = await invoke("load_homework"), absences = await invoke("load_absences");
      return { settings: { ...state.settings, ...settings }, homework: homework ?? [], absences: absences ?? [] };
    } catch (err) {
      // Fichier bloqué un instant, par un antivirus par exemple : on réessaie avant de déranger.
      if (attempt === 3 || isDamaged(err)) throw err;
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
}
const isDamaged = (err) => String(err).startsWith("Fichier abîmé"); // même texte dans lib.rs

/** Bloque l'application tant que les données ne sont pas lues : rien n'est affiché ni enregistré. */
async function loadStore() {
  let skipped = false;
  for (;;) {
    try {
      Object.assign(state, await readStore());
      els.recovery.hidden = true;
      // La dernière sauvegarde auto contient peut-être ce qui manque : ne pas la remplacer.
      if (skipped) state.settings = await invoke("save_settings", { settings: { ...state.settings, autoBackup: false } });
      return;
    } catch (err) {
      const damaged = isDamaged(err);
      els.recoveryText.textContent = damaged
        ? "Un fichier de données est abîmé. Rien n'a été effacé. Tu peux continuer sans lui : il est gardé de côté, et la sauvegarde auto est mise en pause pour protéger ta dernière copie. Importe ensuite cette copie, puis réactive la sauvegarde auto dans Réglages."
        : "Rien n'a été effacé. Un autre programme bloque peut-être les fichiers : attends un instant, puis réessaie.";
      els.recoveryDetail.textContent = String(err);
      els.recoverySkip.hidden = !damaged;
      els.recovery.hidden = false;
      await hideSplash();
      const button = await new Promise((resolve) => {
        els.recoveryRetry.onclick = els.recoverySkip.onclick = (e) => resolve(e.currentTarget);
        els.recoveryRetry.focus();
      });
      if (button === els.recoverySkip) {
        try { await invoke("set_aside_damaged"); skipped = true; } catch {} // la relecture dira pourquoi
      }
    }
  }
}

/** Version web : un autre onglet a enregistré quelque chose. */
let reloading = false, reloadAgain = false;
async function reloadStore() {
  reloadAgain = true;
  if (reloading) return;
  reloading = true;
  try {
    while (reloadAgain) {
      reloadAgain = false;
      if (state.syncing) { await new Promise((r) => setTimeout(r, 500)); reloadAgain = true; continue; }
      const mark = edits;
      const next = await readStore(), cache = await invoke("load_cached_schedule");
      if (mark !== edits || state.syncing) { reloadAgain = true; continue; } // changé ici pendant la lecture
      // Premier agenda ajouté, ou tout effacé, dans l'autre onglet : on repart du début.
      if (!next.settings.calendars.length !== els.app.hidden) { location.reload(); return; }
      Object.assign(state, next, { cache });
      applyTheme(state.settings.theme);
      applyMotion(state.settings.animations);
      rebuild();
      if (!els.app.hidden) render();
      renderCourseAbsence();
      renderCourseHomework();
    }
  } catch {} finally { reloading = false; } // l'affichage actuel reste valable
}

async function boot() {
  try { setMode(localStorage.getItem(VIEW_KEY)); } catch { setMode("week"); }
  await loadStore();
  startCrashReports();
  applyTheme(state.settings.theme === "light" ? "light" : "dark");
  applyMotion(state.settings.animations);
  setZone(state.settings.timezone);
  state.selected = lastToday = startOfDay(nowWall());
  try { await listen("data-changed", reloadStore); } catch {}
  try { await listen("sync-progress", (e) => progress.step(e.payload ?? {})); } catch {}

  try {
    await listen("deep-link://new-url", (e) => openLinks(e.payload));
    pendingLinks = await invoke("plugin:deep-link|get_current");
  } catch {}

  if (!state.settings.calendars.length) {
    els.onboarding.hidden = false;
    await hideSplash();
    openLinks(pendingLinks);
    els.onboardingUrl.focus();
    return;
  }

  try { state.cache = (await invoke("load_cached_schedule")) ?? { calendars: {} }; } catch {}
  state.cache.calendars ??= {};
  rebuild();
  showApp();
  hideSplash().then(() => openLinks(pendingLinks));
  startTimers();
  if (shouldAutoRefresh()) refresh();
  if (!lastAutoBackup()) autoBackup.schedule(); // première copie des données déjà présentes
}

boot();
