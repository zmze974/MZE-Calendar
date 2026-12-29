import test from "node:test";
import assert from "node:assert/strict";
import qrcode from "../src/vendor/qrcode.js";
import { manualRecord } from "../src/absences.js";
import { LINK_PREFIX, MAX_CODE, MAX_QR_CHARS, MAX_SHARED, decodeHomework, encodeHomework, makeBackup, mergeBackup, readBackup } from "../src/transfer.js";

const items = [{ subject: "R3.15 Réseaux", text: "TP « Wireshark » 🦈\nligne 2", day: "2027-01-08" }, { subject: "Anglais", text: "Exo", day: null }];

test("partage : aller-retour par code et par lien", () => {
  const code = encodeHomework(items);
  assert.match(code, /^[\w-]+$/);
  assert.deepEqual(decodeHomework(code), items);
  assert.deepEqual(decodeHomework(`Tiens : ${LINK_PREFIX}${code}\n`), items);
  assert.deepEqual(decodeHomework(code.replace(/(.{20})/g, "$1\n")), items);
});

test("partage : contenu invalide refusé", () => {
  const raw = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  for (const bad of ["", "<script>", encodeHomework(items).slice(0, -9), raw({}), raw([1, []]), raw([2, [["a", "b"]]]), raw([1, [["a"]]]),
    raw([1, [["a", "b", "2027-02-30"]]]), raw([1, [["a", "x".repeat(501)]]]), raw([1, [[{}, "b"]]]), raw([1, Array(MAX_SHARED + 1).fill(["a", "b"])]), "A".repeat(50_000)]) {
    assert.throws(() => decodeHomework(bad), Error, bad.slice(0, 40));
  }
});

test("le plus grand partage accepté tient dans un QR code", () => {
  const qr = qrcode(0, "L");
  qr.addData("a".repeat(MAX_QR_CHARS));
  qr.make();
  assert.ok(qr.getModuleCount() <= 125);
});

const cal = (id, url, name = "A") => ({ id, name, url, color: "#0A84FF", visible: true });
const hw = (id, text, o = {}) => ({ id, subject: "S", text, done: false, calendarId: "main", after: "2026-12-01T00:00:00.000Z",
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", ...o });
const abs = (id, o = {}) => ({ id, calendarId: "main", subject: "S", courseType: null, location: null, start: "2026-12-10T06:00:00.000Z",
  end: "2026-12-10T10:00:00.000Z", status: "unjustified", reason: "", updatedAt: "2026-12-10T10:00:00.000Z", ...o });
const prefs = { theme: "dark", hidePast: false, showWeekend: false, lowData: false, animations: null, fixTimes: false, timezone: "local", mobileTabs: ["homework", "campus"] };
const data = (o = {}) => ({ settings: { ...prefs, calendars: [] }, homework: [], absences: [], ...o });
const options = { newId: () => "neuf", homeworkKey: (h) => `${h.subject}|${h.text}` };

test("sauvegarde : restauration complète sur une app vide", () => {
  const full = data({ settings: { ...prefs, theme: "light", calendars: [cal("main", "https://a.fr/x")] }, homework: [hw("1", "a", { dueDate: "2027-01-08" })], absences: [abs("main|u|s")] });
  const out = mergeBackup(data(), readBackup(makeBackup(full)), { ...options, preferences: true });
  assert.deepEqual([out.settings, out.homework, out.absences], [full.settings, full.homework, full.absences]);
});

test("sauvegarde : importer deux fois ne change rien", () => {
  const full = data({ settings: { ...prefs, calendars: [cal("main", "https://a.fr/x")] }, homework: [hw("1", "a")], absences: [abs("main|u|s")] });
  const { stats } = mergeBackup(full, readBackup(makeBackup(full)), options);
  assert.ok(Object.values(stats).every((n) => n === 0));
});

test("sauvegarde : fusion sans rien perdre ici", () => {
  const local = data({ settings: { ...prefs, calendars: [cal("main", "https://a.fr/moi")] },
    homework: [hw("1", "récent ici", { updatedAt: "2026-12-20T00:00:00.000Z" }), hw("2", "ancien ici")], absences: [abs("main|u|s")] });
  const other = data({ settings: { ...prefs, theme: "light", calendars: [cal("main", "https://a.fr/ami"), cal("z", "webcal://a.fr/moi")] },
    homework: [hw("1", "vieux"), hw("2", "plus récent", { updatedAt: "2026-12-21T00:00:00.000Z" }), hw("3", "ancien ici"), hw("4", "nouveau")],
    absences: [abs("main|u|s"), abs("z|u|s|1", { calendarId: "z", start: "2026-12-10T08:00:00.000Z" })] });
  const out = mergeBackup(local, readBackup(makeBackup(other)), options);
  assert.deepEqual(out.settings.calendars.map((c) => c.id), ["main", "neuf"]);
  assert.equal(out.settings.theme, "dark");
  assert.deepEqual(out.homework.map((h) => h.text), ["récent ici", "plus récent", "nouveau"]);
  assert.equal(out.homework[2].calendarId, "neuf");
  // L'absence de l'ami est rangée dans son agenda ; le créneau déjà compté ici est ignoré.
  assert.deepEqual(out.absences.map((r) => r.id), ["main|u|s", "neuf|u|s"]);
});

test("sauvegarde : contenu piégé neutralisé", () => {
  assert.throws(() => readBackup("{"));
  assert.throws(() => readBackup('{"app":"autre"}'));
  const bad = data({ settings: { theme: "<x>", mobileTabs: ["settings", "campus"], calendars: [cal("a", "javascript:alert(1)"), { ...cal("b", "https://b.fr"), color: "red;}" }] },
    homework: [hw("1", "ok", { __proto__: { x: 1 }, onclick: "x" }), hw("2", 5), hw("3", "x", { after: "hier" }), hw("4", "x", { dueDate: "2027-13-01" })],
    absences: [abs("a", { status: "x" }), abs("b", { end: "2020-01-01T00:00:00Z" })] });
  const b = readBackup(makeBackup(bad));
  assert.deepEqual([b.calendars.length, b.calendars[0].color, b.homework.length, b.absences.length, b.ignored], [1, "#0A84FF", 1, 0, 6]);
  assert.ok(!("onclick" in b.homework[0]));
  assert.deepEqual(b.preferences, { mobileTabs: ["campus"] });
});

test("partage groupé : tout le lot tient dans un seul code", () => {
  const lot = Array.from({ length: 40 }, (_, i) => ({ subject: `R3.${i} Matière é`, text: `Exercice ${i}`, day: i % 2 ? "2027-01-08" : null }));
  assert.deepEqual(decodeHomework(encodeHomework(lot)), lot);
  assert.ok(LINK_PREFIX.length + encodeHomework(lot).length > MAX_QR_CHARS); // trop dense : code texte
  assert.ok(LINK_PREFIX.length + encodeHomework(lot.slice(0, 8)).length <= MAX_QR_CHARS);
  assert.ok(encodeHomework(lot).length < MAX_CODE);
});

test("sauvegarde : heures par semestre et période, seulement si valides", () => {
  const read = (s) => readBackup(makeBackup({ settings: { calendars: [], ...s }, homework: [], absences: [] })).preferences;
  assert.deepEqual(read({ periodHours: { "2026-1": 400, custom: 90, "2026-3": 5, "2026-2": 1.5, x: 9 } }).periodHours, { "2026-1": 400, custom: 90 });
  const customPeriod = { from: "2026-09-01", to: "2027-01-15" };
  assert.deepEqual(read({ customPeriod }).customPeriod, customPeriod);
  for (const bad of [{ from: "2027-01-15", to: "2026-09-01" }, { from: "x", to: "y" }, null, 3]) assert.equal(read({ customPeriod: bad }).customPeriod, undefined);
});

test("sauvegarde : une absence manuelle fait l'aller-retour sans se doubler", () => {
  const r = manualRecord({ id: "x", start: new Date("2026-10-10T08:00:00Z"), hours: 2, status: "unjustified" }, new Date(0));
  const backup = readBackup(makeBackup({ settings: { calendars: [] }, homework: [], absences: [r] }));
  assert.deepEqual(backup.absences, [r]);
  const local = { settings: { calendars: [] }, homework: [], absences: [r] };
  assert.equal(mergeBackup(local, backup, { newId: () => "n", homeworkKey: (h) => h.id }).absences.length, 1);
});

test("ancien nom : sauvegardes et liens MZE Calendar toujours acceptés", () => {
  const h = { id: "h", subject: "R1", text: "TP", done: false, calendarId: "main", after: "2026-10-01T00:00:00.000Z", createdAt: "2026-10-01T00:00:00.000Z", updatedAt: "2026-10-01T00:00:00.000Z" };
  const now = makeBackup({ settings: { calendars: [] }, homework: [h], absences: [] });
  assert.equal(JSON.parse(now).app, "meridian");
  const old = now.replace('"app": "meridian"', '"app": "mze-calendar"');
  assert.notEqual(old, now);
  assert.deepEqual(readBackup(old), readBackup(now));
  assert.throws(() => readBackup(now.replace('"app": "meridian"', '"app": "autre"')), /pas une sauvegarde Meridian/);

  const code = encodeHomework([{ subject: "R1", text: "TP", day: null }]);
  assert.ok(LINK_PREFIX.startsWith("meridian://"));
  assert.deepEqual(decodeHomework(`mzecal://homework?d=${code}`), decodeHomework(LINK_PREFIX + code));
});

test("sauvegarde web : deux fichiers du même nom restent deux agendas", () => {
  const file = (id) => cal(id, "local:ADECal.ics");
  const saved = data({ settings: { calendars: [file("main"), file("ami")] }, absences: [abs("main|u|s"), abs("ami|v|s", { calendarId: "ami" })] });
  const read = readBackup(makeBackup(saved), { files: true });
  const out = mergeBackup(data({ settings: { calendars: [] } }), read, options);
  assert.deepEqual(out.settings.calendars.map((c) => c.id), ["main", "ami"]);
  assert.deepEqual(out.absences.map((r) => r.calendarId), ["main", "ami"]);
  assert.equal(mergeBackup({ ...saved }, read, options).stats.calendars, 0); // réimport : pas de doublon
});
