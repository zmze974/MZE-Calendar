// Une seule interface, trois environnements : application Tauri, version web (PWA),
// et démonstration avec des données factices (« ?demo » dans un navigateur).

export const isNative = Boolean(window.__TAURI__);
export const isWeb = !isNative;
export const isStandalone = isWeb && (["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true);
export const isIos = isWeb && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

// Chrome et Edge : fenêtre d'installation native. Écouté ici, avant le chargement des données,
// car l'événement peut arriver avant que l'interface soit prête.
export const install = { prompt: null, onchange: null };
if (isWeb && !isStandalone) {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install.prompt = e; install.onchange?.(); });
}

const demo = isWeb && new URLSearchParams(location.search).has("demo");

async function load() {
  if (isNative) return [window.__TAURI__.core.invoke, window.__TAURI__.event.listen];
  if (demo) { const m = await import("./mock.js"); return [m.mockInvoke, m.mockListen]; }
  const m = await import("./web-backend.js");
  return [m.webInvoke, m.webListen];
}

export const [invoke, listen] = await load();

document.documentElement.classList.toggle("web", isWeb);

// Hors-ligne : seulement sur le site construit par scripts/build-web.mjs.
if (isWeb && !demo && document.querySelector('link[rel="manifest"]') && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {});
}
