// Import d'une sauvegarde dans la version web, avec le vrai backend web et un établissement injoignable.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storeBackup } from "../src/backup-import.js";
import { WEB_BLOCKED, makeBackup, mergeBackup, readBackup } from "../src/transfer.js";

// IndexedDB réduit à ce que le backend utilise. `stuck` : nombre de transactions qui ne répondront jamais.
const db = { data: new Map(), stuck: 0, broken: "" };
function fakeTransaction() {
  const tx = { error: null, abort() {} }, writes = [], queue = [];
  const later = (run) => { const req = {}; queue.push(() => { run(req); req.onsuccess?.(); }); return req; };
  tx.objectStore = () => ({
    get: (key) => later((req) => { req.result = structuredClone(db.data.get(key)); }),
    put: (value, key) => later(() => { if (key === db.broken) throw new Error("plein"); writes.push([key, structuredClone(value)]); }),
    clear: () => later(() => db.data.clear()),
  });
  if (db.stuck > 0) { db.stuck--; return tx; }
  queueMicrotask(() => {
    try { while (queue.length) queue.shift()(); } catch { tx.onabort(); return; }
    for (const [key, value] of writes) db.data.set(key, value);
    tx.oncomplete();
  });
  return tx;
}
globalThis.indexedDB = { open() {
  const req = { result: { transaction: fakeTransaction, close() {} } };
  queueMicrotask(() => req.onsuccess());
  return req;
} };
globalThis.BroadcastChannel = undefined; // un canal ouvert empêcherait le test de finir
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
let requests = 0;
globalThis.fetch = async () => { requests++; throw new TypeError("Failed to fetch"); }; // CORS
const { webInvoke } = await import("../src/web-backend.js");

const ADE = "https://ade.univ-reunion.fr/jsp/x.ics";
const at = "2026-12-14T00:00:00.000Z";
const homework = [{ id: "h", subject: "R3.15", text: "TP", done: false, calendarId: "main", after: at, createdAt: at, updatedAt: at }];
const absences = [{ id: "main|u|s", calendarId: "main", subject: "R3.15", courseType: null, location: null, start: at, end: "2026-12-14T02:00:00.000Z", status: "unjustified", reason: "", updatedAt: at }];
const courses = [{ uid: "u", subject: "R3.15", courseType: "TP", location: "B12", details: [], start: at, end: "2026-12-14T02:00:00.000Z", allDay: false, floating: false, slots: [] }];
const phone = (cache) => ({ settings: { calendars: [{ id: "main", name: "ADE", url: ADE, color: "#0A84FF", visible: true }], theme: "light" }, homework, absences,
  cache: { calendars: cache ? { main: { fetchedAt: at, sourceUrl: ADE, courses } } : {} } });

/** Ce que fait « Importer » sur l'écran de bienvenue, réglages compris. */
async function importInto(source) {
  const local = { settings: await webInvoke("load_settings"), homework: [], absences: [], cache: { calendars: {} } };
  const merged = mergeBackup(local, readBackup(makeBackup(source), { files: true }), { newId: () => "neuf", homeworkKey: (h) => h.text, preferences: true });
  return storeBackup(webInvoke, local, merged);
}
const syncFails = () => assert.rejects(webInvoke("sync_calendar", { id: "main", url: ADE }), (err) => err === WEB_BLOCKED);

beforeEach(async () => { Object.assign(db, { stuck: 0, broken: "" }); requests = 0; await webInvoke("reset_data"); });

test("après réinitialisation, sauvegarde avec cours : tout est enregistré sans réseau, et survit au blocage CORS", async () => {
  const { settings, cacheError } = await importInto(phone(true));
  assert.equal(requests, 0);
  assert.deepEqual([settings.theme, settings.calendars.length, cacheError], ["light", 1, null]);
  await syncFails();
  assert.deepEqual(await webInvoke("load_homework"), homework);
  assert.deepEqual(await webInvoke("load_absences"), absences);
  assert.deepEqual((await webInvoke("load_cached_schedule")).calendars.main.courses, courses);
});

test("sauvegarde sans cours : données gardées, et le blocage CORS dit quoi faire", async () => {
  await importInto(phone(false));
  assert.equal(requests, 0);
  await syncFails();
  assert.deepEqual(await webInvoke("load_homework"), homework);
  assert.deepEqual((await webInvoke("load_cached_schedule")).calendars, {});
  for (const word of [".apk", ".msi", ".ics"]) assert.ok(WEB_BLOCKED.includes(word));
});

test("stockage muet : une reconnexion suffit, sinon l'import échoue avec un message au lieu de tourner sans fin", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const run = async (promise) => {
    let done = false;
    const result = promise.then((value) => ({ value }), (error) => ({ error })).finally(() => { done = true; });
    for (let i = 0; i < 20 && !done; i++) { await new Promise(setImmediate); t.mock.timers.tick(8000); }
    assert.ok(done, "l'import ne se termine jamais");
    return result;
  };
  const local = { settings: { calendars: [] }, homework: [], absences: [] };
  const merged = { ...phone(false), restored: {} };
  db.stuck = 1;
  assert.equal((await run(storeBackup(webInvoke, local, merged))).error, undefined);
  db.stuck = Infinity;
  assert.match((await run(storeBackup(webInvoke, local, merged))).error, /stockage.*ne répond pas/);
});

test("écriture refusée : rien n'est importé à moitié ; sans place pour les cours, le reste est gardé", async () => {
  db.broken = "settings";
  await assert.rejects(importInto(phone(true)));
  assert.deepEqual([await webInvoke("load_homework"), await webInvoke("load_absences")], [[], []]);
  db.broken = "";
  const noRoom = (cmd, args) => (cmd === "restore_cache" ? Promise.reject("plein") : webInvoke(cmd, args));
  const local = { settings: await webInvoke("load_settings"), homework: [], absences: [] };
  const { cacheError } = await storeBackup(noRoom, local, { ...phone(true), restored: { main: { fetchedAt: at, sourceUrl: ADE, courses } } });
  assert.equal(cacheError, "plein");
  assert.deepEqual(await webInvoke("load_homework"), homework);
});

test("bouton « Importer » : n'attend jamais le réseau et n'affiche qu'un message", () => {
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const start = app.indexOf('els.backupConfirm.addEventListener("click"');
  const handler = app.slice(start, app.indexOf("\n}));", start));
  assert.doesNotMatch(handler, /await (refresh|syncCalendars)/);
  assert.ok(handler.includes("refresh({ quiet: true })") && handler.includes("busy(els.backupConfirm") && handler.includes("Import impossible"));
  assert.match(app, /try \{ await action\(\); \} finally \{ btn\.removeAttribute\("aria-busy"\); \}/);
});
