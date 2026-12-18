// MZE Calendar — frontend (JS pur, aucune étape de build).
import { mockInvoke } from "./mock.js";

const invoke = window.__TAURI__?.core?.invoke ?? mockInvoke; // mock = aperçu navigateur

const STALE_MS = 30 * 60 * 1000;
const DAY_MS = 86_400_000;

const $ = (id) => document.getElementById(id);
const els = {
  onboarding: $("onboarding"), onboardingForm: $("onboardingForm"), onboardingUrl: $("onboardingUrl"),
  onboardingError: $("onboardingError"), onboardingSubmit: $("onboardingSubmit"),
  app: $("app"), monthLabel: $("monthLabel"), dayTitle: $("dayTitle"), weekDays: $("weekDays"),
  syncStatus: $("syncStatus"), todayBtn: $("todayBtn"), refreshBtn: $("refreshBtn"),
  settingsBtn: $("settingsBtn"), prevWeek: $("prevWeek"), nextWeek: $("nextWeek"),
  dayView: $("dayView"), ptr: $("ptr"), settings: $("settings"), urlForm: $("urlForm"),
  settingsUrl: $("settingsUrl"), settingsError: $("settingsError"), settingsSave: $("settingsSave"),
  lastSync: $("lastSync"), toast: $("toast"),
  splash: $("splash"), helpBtn: $("helpBtn"), help: $("help"),
};

const state = {
  settings: { icsUrl: null, theme: "dark" },
  cache: null,
  byDay: new Map(),
  selected: startOfDay(new Date()),
  syncing: false,
  error: null,
  lastAttempt: 0,
};

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function startOfWeek(d) { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); }
function dayKey(d) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function sameDay(a, b) { return dayKey(a) === dayKey(b); }

const fmtTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const fmtDow = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const fmtTitle = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const fmtMonth = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const fmtShortDate = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });

function fmtSync(date) {
  if (!date) return "—";
  return sameDay(date, new Date()) ? fmtTime.format(date) : `${fmtShortDate.format(date)} ${fmtTime.format(date)}`;
}

function fmtDuration(ms) {
  if (ms < 60000) return "moins d'1 min";
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
}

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

function setCache(cache) {
  state.cache = cache;
  state.byDay = new Map();
  for (const c of cache?.courses ?? []) {
    const course = { ...c, s: new Date(c.start), e: new Date(c.end) };
    const key = dayKey(course.s);
    if (!state.byDay.has(key)) state.byDay.set(key, []);
    state.byDay.get(key).push(course);
  }
  for (const list of state.byDay.values()) list.sort((a, b) => a.s - b.s);
}

const fetchedAt = () => (state.cache ? new Date(state.cache.fetchedAt) : null);
const isStale = () => !state.cache || Date.now() - fetchedAt() > STALE_MS;
// Après un échec, on attend 5 min avant de retenter automatiquement.
const shouldAutoRefresh = () => isStale() && Date.now() - state.lastAttempt > 5 * 60_000;

async function refresh({ manual = false } = {}) {
  const url = state.settings.icsUrl;
  if (!url || state.syncing) return;
  state.syncing = true;
  state.lastAttempt = Date.now();
  renderStatus();
  try {
    setCache(await invoke("fetch_schedule", { url }));
    state.error = null;
    render();
    if (manual) toast("Emploi du temps à jour");
  } catch (err) {
    // Règle d'or : le cache reste intact côté Rust, on garde l'affichage.
    state.error = String(err);
    if (manual) toast(state.error);
    if (!state.cache) renderDay();
  } finally {
    state.syncing = false;
    renderStatus();
  }
}

// ---------------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------------

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ICON_PIN = '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const ICON_USER = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
const ICON_EMPTY = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4"/></svg>';

function visibleDays(monday) {
  const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
  for (const i of [5, 6]) {
    const d = addDays(monday, i);
    if (state.byDay.has(dayKey(d)) || sameDay(d, state.selected)) days.push(d);
  }
  return days;
}

function renderWeek() {
  const today = new Date();
  els.weekDays.innerHTML = visibleDays(startOfWeek(state.selected)).map((d) => {
    const cls = ["day-btn", sameDay(d, state.selected) && "selected", sameDay(d, today) && "today"].filter(Boolean).join(" ");
    const has = state.byDay.has(dayKey(d));
    return `<button type="button" class="${cls}" data-day="${d.getTime()}" aria-pressed="${sameDay(d, state.selected)}"
              aria-label="${esc(fmtTitle.format(d))}">
              <span class="dow">${esc(fmtDow.format(d).replace(".", ""))}</span>
              <span class="num">${d.getDate()}</span>
              <span class="dot${has ? "" : " empty"}"></span>
            </button>`;
  }).join("");
  els.monthLabel.textContent = fmtMonth.format(state.selected);
  els.dayTitle.textContent = sameDay(state.selected, today) ? "Aujourd'hui" : fmtTitle.format(state.selected);
  els.todayBtn.hidden = sameDay(state.selected, today);
}

function courseCard(c, now, overlapping = false) {
  const isNow = now >= c.s && now < c.e;
  const isPast = now >= c.e;
  const details = c.details?.length ? `<p class="meta">${ICON_USER}<span>${esc(c.details.join(" · "))}</span></p>` : "";
  const location = c.location ? `<p class="meta">${ICON_PIN}<span>${esc(c.location)}</span></p>` : "";
  const tag = c.courseType ? `<span class="tag">${esc(c.courseType)}</span>` : "";
  let live = "";
  if (isNow) {
    const pct = Math.min(100, Math.max(0, ((now - c.s) / (c.e - c.s)) * 100));
    live = `<div class="now-badge"><span>En cours · fin dans ${fmtDuration(c.e - now)}</span>
              <span class="progress"><i style="width:${pct.toFixed(1)}%"></i></span></div>`;
  }
  return `<article class="card course${isNow ? " now" : ""}${isPast ? " past" : ""}${overlapping ? " overlapping" : ""}" style="--c:${subjectColor(c.subject)}">
    <div class="course-time">
      ${c.allDay ? '<span class="start">Journée</span>' : `<span class="start">${fmtTime.format(c.s)}</span><span class="end">${fmtTime.format(c.e)}</span>`}
    </div>
    <div class="course-bar"></div>
    <div class="course-body">
      <div class="course-head"><h3>${esc(c.subject)}</h3>${tag}</div>
      ${location}${details}${live}
    </div>
  </article>`;
}

function renderDay() {
  const courses = state.byDay.get(dayKey(state.selected)) ?? [];
  if (!courses.length) {
    const msg = !state.cache && state.error
      ? `<strong>Impossible de charger l'emploi du temps</strong><span>${esc(state.error)}</span>`
      : !state.cache
        ? "<strong>Chargement…</strong>"
        : "<strong>Aucun cours</strong><span>Profite de ta journée.</span>";
    els.dayView.innerHTML = `<div class="empty-state">${ICON_EMPTY}${msg}</div>`;
    return;
  }
  const now = new Date();
  const parts = [];
  let lastEnd = null; // fin la plus tardive vue jusqu'ici (gère 3 cours qui se chevauchent)
  for (const c of courses) {
    const overlapping = lastEnd !== null && c.s < lastEnd;
    if (overlapping) parts.push('<p class="gap overlap">En même temps que le cours précédent</p>');
    else if (lastEnd !== null && c.s - lastEnd >= 15 * 60000) parts.push(`<p class="gap">Pause · ${fmtDuration(c.s - lastEnd)}</p>`);
    parts.push(courseCard(c, now, overlapping));
    if (lastEnd === null || c.e > lastEnd) lastEnd = c.e;
  }
  els.dayView.innerHTML = parts.join("");
}

function renderStatus() {
  els.refreshBtn.classList.toggle("spinning", state.syncing);
  els.refreshBtn.disabled = state.syncing;
  const s = els.syncStatus;
  s.classList.remove("offline");
  s.title = "";
  if (state.syncing) {
    s.textContent = "Synchronisation…";
  } else if (state.error && state.cache) {
    s.classList.add("offline");
    s.textContent = `Hors ligne — dernière maj : ${fmtSync(fetchedAt())}`;
    s.title = state.error;
  } else if (state.cache) {
    s.textContent = `Mis à jour à ${fmtSync(fetchedAt())}`;
  } else {
    s.textContent = "";
  }
  els.lastSync.textContent = fmtSync(fetchedAt());
}

function render() { renderWeek(); renderDay(); renderStatus(); }

function select(date) {
  state.selected = startOfDay(date);
  renderWeek();
  renderDay();
}

function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => els.toast.classList.remove("show"), 3200);
}

// ---------------------------------------------------------------------------
// Thème
// ---------------------------------------------------------------------------

function applyTheme(theme) {
  document.querySelector('meta[name="color-scheme"]').content = theme;
  try { localStorage.setItem("mze-theme", theme); } catch {}
  for (const r of document.querySelectorAll('input[name="theme"]')) r.checked = r.value === theme;
}

// ---------------------------------------------------------------------------
// Onboarding & réglages
// ---------------------------------------------------------------------------

async function connectUrl(url, { button, errorEl }) {
  errorEl.textContent = "";
  if (!url.trim()) { errorEl.textContent = "Colle d'abord le lien de ton calendrier."; return false; }
  const label = button.textContent;
  button.disabled = true;
  button.textContent = "Vérification…";
  try {
    const cache = await invoke("fetch_schedule", { url });
    state.settings = await invoke("save_settings", { url, theme: null });
    state.error = null;
    setCache(cache);
    return true;
  } catch (err) {
    errorEl.textContent = String(err);
    return false;
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

function showApp() {
  els.onboarding.hidden = true;
  els.app.hidden = false;
  render();
}

els.onboardingForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await connectUrl(els.onboardingUrl.value, { button: els.onboardingSubmit, errorEl: els.onboardingError })) {
    select(new Date());
    showApp();
  }
});

els.settingsBtn.addEventListener("click", () => {
  els.settingsUrl.value = state.settings.icsUrl ?? "";
  els.settingsError.textContent = "";
  renderStatus();
  els.settings.showModal();
});

els.urlForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await connectUrl(els.settingsUrl.value, { button: els.settingsSave, errorEl: els.settingsError })) {
    render();
    els.settings.close();
    toast("Nouveau calendrier enregistré");
  }
});

for (const radio of document.querySelectorAll('input[name="theme"]')) {
  radio.addEventListener("change", async () => {
    applyTheme(radio.value);
    try { state.settings = await invoke("save_settings", { url: null, theme: radio.value }); }
    catch (err) { toast(String(err)); }
  });
}

els.helpBtn.addEventListener("click", () => els.help.showModal());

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
els.prevWeek.addEventListener("click", () => select(addDays(startOfWeek(state.selected), -7)));
els.nextWeek.addEventListener("click", () => select(addDays(startOfWeek(state.selected), 7)));
els.todayBtn.addEventListener("click", () => select(new Date()));
els.refreshBtn.addEventListener("click", () => refresh({ manual: true }));

/** Jour suivant/précédent, en sautant les week-ends vides. */
function step(dir) {
  let d = addDays(state.selected, dir);
  while ((d.getDay() === 0 || d.getDay() === 6) && !state.byDay.has(dayKey(d))) d = addDays(d, dir);
  select(d);
}

document.addEventListener("keydown", (e) => {
  if (els.app.hidden || els.settings.open || e.target.matches("input")) return;
  if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
  else if (e.key.toLowerCase() === "t") select(new Date());
});

// Gestes tactiles : glisser horizontalement = changer de jour ; tirer vers le bas = actualiser.
{
  let x0 = 0, y0 = 0, pulling = false, dy = 0;
  const PULL = 70;
  els.dayView.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    x0 = t.clientX; y0 = t.clientY; dy = 0;
    pulling = window.scrollY <= 0 && !state.syncing;
  }, { passive: true });
  els.dayView.addEventListener("touchmove", (e) => {
    if (!pulling) return;
    const t = e.touches[0];
    dy = t.clientY - y0;
    if (Math.abs(t.clientX - x0) > Math.abs(dy)) { els.ptr.style.height = "0"; return; }
    els.ptr.style.height = `${Math.min(Math.max(dy, 0), PULL) * 0.7}px`;
  }, { passive: true });
  els.dayView.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - x0;
    const dyEnd = t.clientY - y0;
    if (pulling && dyEnd > PULL && Math.abs(dyEnd) > Math.abs(dx)) {
      els.ptr.classList.add("active");
      refresh({ manual: true }).finally(() => { els.ptr.classList.remove("active"); els.ptr.style.height = "0"; });
      return;
    }
    els.ptr.style.height = "0";
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dyEnd) * 1.5) step(dx < 0 ? 1 : -1);
  }, { passive: true });
}

// ---------------------------------------------------------------------------
// Démarrage : cache d'abord, réseau ensuite
// ---------------------------------------------------------------------------

// Écran de lancement : reste affiché au moins un court instant pour éviter un flash.
const SPLASH_MIN_MS = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700;
const bootStart = performance.now();

async function hideSplash() {
  const wait = SPLASH_MIN_MS - (performance.now() - bootStart);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  els.splash.classList.add("leaving");
  els.splash.addEventListener("transitionend", () => els.splash.remove(), { once: true });
  setTimeout(() => els.splash.remove(), 600); // filet de sécurité
}

async function boot() {
  try { state.settings = await invoke("load_settings"); } catch {}
  applyTheme(state.settings.theme === "light" ? "light" : "dark");

  if (!state.settings.icsUrl) {
    els.onboarding.hidden = false;
    await hideSplash();
    els.onboardingUrl.focus();
    return;
  }

  try { setCache(await invoke("load_cached_schedule")); } catch {}
  showApp();
  hideSplash();
  if (shouldAutoRefresh()) refresh();

  // Indicateur « en cours » + rafraîchissement auto toutes les 30 min.
  setInterval(() => {
    if (sameDay(state.selected, new Date())) renderDay();
    if (shouldAutoRefresh()) refresh();
  }, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    render();
    if (shouldAutoRefresh()) refresh();
  });
}

boot();
