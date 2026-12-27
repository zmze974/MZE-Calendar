// Hors-ligne. scripts/build-web.mjs remplace la version et la liste des fichiers.
// Les adresses sont relatives : le site fonctionne dans un sous-dossier (GitHub Pages).
const PREFIX = "mze-calendar-";
const CACHE = `${PREFIX}__VERSION__`;
const FILES = __FILES__;

self.addEventListener("install", (e) => {
  // Tout ou rien. Pas de skipWaiting : une page ouverte garde une version cohérente,
  // la nouvelle s'active à la prochaine ouverture de l'application.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  // Les autres sites du même compte GitHub partagent ce stockage : ne toucher qu'au nôtre.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Les agendas des établissements ne passent jamais par ce cache.
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
