import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../proxy/worker.js";
import { checkUrl, isAllowedOrigin } from "../proxy/check-url.js";
import { WEB_BLOCKED } from "../src/transfer.js";
import { downloadIcs } from "../src/web-download.js";

const ADE = "https://ade.univ-reunion.fr/jsp/x.jsp?data=a&b=1,2";
const RELAY = "https://relais.exemple.workers.dev";
const SITE = "https://zmze974.github.io";
const ICS = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";
const realFetch = globalThis.fetch;
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
afterEach(() => { globalThis.fetch = realFetch; navigator.onLine = true; });

/** Remplace le réseau par `answer(url)` et note les adresses demandées. */
function network(answer) {
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(String(url)); return answer(String(url)); };
  return asked;
}
const ask = (url, { origin = SITE, method = "GET" } = {}) => worker.fetch(new Request(`${RELAY}/?url=${encodeURIComponent(url)}`, { method, headers: { origin } }));

test("relais : adresses publiques acceptées, locales, privées et déguisées refusées", () => {
  for (const ok of [ADE, "http://ade.univ.fr/x.ics", "https://ade.univ.fr:8443/x", "https://10.univ.fr/x"]) assert.ok(checkUrl(ok), ok);
  for (const bad of [null, "", "x", "ftp://univ.fr/x", "file:///etc/passwd", "javascript:alert(1)", "webcal://univ.fr/x", "https://moi:mdp@univ.fr/", "https://univ.fr:22/",
    "http://localhost/", "http://LOCALHOST./", "http://a.localhost/", "http://intranet/", "http://nas.local/", "http://metadata.google.internal/", "http://routeur.lan/",
    "http://127.0.0.1/", "http://10.0.0.1/", "http://172.16.0.1/", "http://192.168.1.1/", "http://169.254.169.254/", "http://0/", "http://127.1/", "http://2130706433/", "http://0x7f.0.0.1/",
    "http://0177.0.0.1/", "http://127.0.0.1./", "http://１２７.0.0.1/", "http://127。0。0。1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fd00::1]/", "http://[fe80::1]/",
    `https://univ.fr/${"x".repeat(2048)}`]) assert.equal(checkUrl(bad), null, String(bad));
});

test("relais : seuls le site et le développement local sont autorisés", async () => {
  for (const ok of [SITE, "http://localhost:8080", "http://127.0.0.1"]) assert.ok(isAllowedOrigin(ok), ok);
  for (const bad of [null, "", "null", `${SITE}.pirate.fr`, "http://zmze974.github.io", "http://localhost.pirate.fr", "http://localhost:80@pirate.fr"]) assert.ok(!isAllowedOrigin(bad), String(bad));
  const asked = network(() => new Response(ICS));
  assert.equal((await ask(ADE, { origin: "https://pirate.fr" })).status, 403);
  assert.equal((await ask(ADE, { method: "POST" })).status, 405);
  assert.equal((await ask("http://169.254.169.254/")).status, 400);
  assert.deepEqual(asked, []);
});

test("relais : le calendrier est renvoyé entier, sans cache", async () => {
  const text = ICS.repeat(5000), asked = network(() => new Response(text));
  const res = await ask(ADE);
  assert.deepEqual([res.status, res.headers.get("access-control-allow-origin"), res.headers.get("cache-control")], [200, SITE, "no-store"]);
  assert.equal(await res.text(), text);
  assert.deepEqual(asked, [ADE]);
});

test("relais : chaque redirection est vérifiée", async () => {
  const to = (location) => new Response(null, { status: 302, headers: { location } });
  for (const bad of ["http://127.0.0.1/", "http://ade.univ-reunion.fr/x", "https://[::1]/", "file:///x"]) {
    const asked = network(() => to(bad));
    assert.equal((await ask(ADE)).status, 400, bad);
    assert.equal(asked.length, 1);
  }
  const loop = network(() => to("/encore"));
  assert.equal((await ask(ADE)).status, 400);
  assert.equal(loop.length, 6);
  network((url) => (url === ADE ? to("/final.ics") : new Response(ICS)));
  assert.equal((await ask(ADE)).status, 200);
});

test("relais : rien d'autre qu'un calendrier de taille raisonnable", async () => {
  network(() => new Response("<html>".repeat(1000)));
  assert.equal((await ask(ADE)).status, 422);
  network(() => new Response(ICS, { headers: { "content-length": "99999999" } }));
  assert.equal((await ask(ADE)).status, 413);
  network(() => new Response(ICS + "x".repeat(11 * 1024 * 1024))); // taille non annoncée
  await assert.rejects((await ask(ADE)).text());
  network(() => new Response("", { status: 404 }));
  const expired = await ask(ADE);
  assert.deepEqual([expired.status, expired.headers.get("x-upstream-status")], [502, "404"]);
  network(() => new Response("", { status: 526 })); // certificat refusé par Cloudflare
  assert.equal((await ask(ADE)).headers.get("x-upstream-status"), null);
});

test("relais : un serveur muet est abandonné", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.fetch = (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  const pending = ask(ADE);
  t.mock.timers.tick(15_000);
  assert.equal((await pending).status, 504);
});

test("relais : aucun journal, ni dans le code ni chez Cloudflare", () => {
  const read = (f) => readFileSync(new URL(`../proxy/${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(read("worker.js").replace(/^\/\/.*$/gm, "") + read("check-url.js"), /console\.|caches\./);
  assert.match(read("wrangler.toml"), /\[observability\]\s+enabled = false/);
});

// ---------- Version web ----------
const cors = () => { throw new TypeError("Failed to fetch"); };
const text = (bytes) => new TextDecoder().decode(bytes);

test("web : lecture directe d'abord, le relais ne sert qu'en cas de blocage CORS", async () => {
  const direct = network(() => new Response(ICS));
  assert.equal(text(await downloadIcs(ADE, { relay: RELAY })), ICS);
  assert.deepEqual(direct, [ADE]);
  const expired = network(() => new Response("", { status: 404 }));
  await assert.rejects(downloadIcs(ADE, { relay: RELAY }), (e) => /404/.test(e));
  assert.equal(expired.length, 1);
});

test("web : agenda bloqué, lu de bout en bout par le vrai relais", async () => {
  const asked = [];
  let fromRelay = false;
  globalThis.fetch = async (url) => {
    asked.push(url);
    if (url.startsWith(RELAY)) { fromRelay = true; return worker.fetch(new Request(url, { headers: { origin: SITE } })); }
    return fromRelay ? new Response(ICS) : cors();
  };
  assert.equal(text(await downloadIcs(ADE, { relay: RELAY })), ICS);
  assert.deepEqual([asked[0], new URL(asked[1]).searchParams.get("url"), asked[2]], [ADE, ADE, ADE]);
});

test("web : relais absent ou en panne, l'import d'un fichier .ics reste proposé", async () => {
  const blocked = (options) => assert.rejects(downloadIcs(ADE, options), (e) => e === WEB_BLOCKED);
  const alone = network(cors);
  await blocked({ relay: "" });
  assert.equal(alone.length, 1);
  await blocked({ relay: RELAY });
  for (const status of [403, 429, 502, 503]) {
    network((url) => (url.startsWith(RELAY) ? new Response("", { status }) : cors()));
    await blocked({ relay: RELAY });
  }
  network((url) => (url.startsWith(RELAY) ? new Response(null, { status: 502, headers: { "x-upstream-status": "403" } }) : cors()));
  await assert.rejects(downloadIcs(ADE, { relay: RELAY }), (e) => /Accès refusé \(403\)/.test(e));
  navigator.onLine = false;
  const offline = network(cors);
  await assert.rejects(downloadIcs(ADE, { relay: RELAY }), (e) => /^Pas de connexion/.test(e));
  assert.equal(offline.length, 1);
});
