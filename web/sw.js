// Hors-ligne. scripts/build-web.mjs remplace la version et la liste des fichiers.
// Les adresses sont relatives : le site fonctionne dans un sous-dossier (GitHub Pages).
// L'adresse fait partie du nom : l'ancien et le nouveau site ne se vident pas l'un l'autre.
const { pathname } = new URL(self.registration.scope);
const PREFIX = `meridian-${pathname}-`;
const OLD_PREFIX = "mze-calendar-"; // ancien nom, utilisé seulement sous /MZE-Calendar/
const isOld = (k) => (k.startsWith(PREFIX) && k !== CACHE) || (pathname === "/MZE-Calendar/" && k.startsWith(OLD_PREFIX));
const CACHE = `${PREFIX}__VERSION__`;
const FILES = __FILES__;

self.addEventListener("install", (e) => {
  // Tout ou rien, puis activation immédiate : sinon, un seul onglet oublié bloque la mise à jour.
  // La page se recharge ensuite toute seule au bon moment (src/update.js).
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Les autres sites du même compte GitHub partagent ce stockage : ne toucher qu'au nôtre.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isOld).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Les agendas des établissements ne passent jamais par ce cache.
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
