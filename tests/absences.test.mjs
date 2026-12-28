import test from "node:test";
import assert from "node:assert/strict";
import { academicYear, bySubject, courseHours, filterRecords, findRecord, isManual, makeRecord, manualRecord, NO_SUBJECT, parseHours, quotas, setRecord, totals } from "../src/absences.js";

const H = 3_600_000;
const key = (s) => s.toLowerCase().replace(/ (cm|td|tp)$/, "");
const rec = (id, subject, day, hours, status) => ({ id, subject, status, start: `2026-12-${day}T06:00:00Z`,
  end: new Date(Date.parse(`2026-12-${day}T06:00:00Z`) + hours * H).toISOString() });
const list = [rec("a", "Réseaux TD", 10, 2, "unjustified"), rec("b", "Réseaux CM", 12, 1.5, "justified"),
  rec("c", "Anglais", 14, 1, "unjustified"), rec("d", "Anglais", 15, 2, "present")];

test("cumul : les présences ne comptent pas en heures", () => {
  assert.deepEqual(totals(list), { unjustified: 3 * H, justified: 1.5 * H, total: 4.5 * H, count: 3, present: 1 });
});

test("détail par matière, TD et CM ensemble", () => {
  assert.deepEqual(bySubject(list, key).map((g) => [g.key, g.total / H, g.count]), [["réseaux", 3.5, 2], ["anglais", 1, 1]]);
});

test("filtres et ordre de l'historique", () => {
  const ids = (f) => filterRecords(list, f, key).map((r) => r.id).join("");
  assert.equal(ids({}), "cba");
  assert.equal(ids({ filter: "justified" }), "b");
  assert.equal(ids({ filter: "present" }), "d");
  assert.equal(ids({ subject: "réseaux" }), "ba");
  assert.equal(ids({ since: new Date("2026-12-13T00:00:00Z") }), "c");
});

test("le motif n'est gardé que pour une absence justifiée", () => {
  const c = { key: "k", cal: { id: "main" }, subject: "S" };
  const t = { s: new Date(0), e: new Date(H), reason: " Médecin " };
  assert.equal(makeRecord(c, "justified", t).reason, "Médecin");
  assert.equal(makeRecord(c, "unjustified", t).reason, "");
});

test("changer « Corriger les horaires » ne compte jamais les heures deux fois", () => {
  const at = (h) => new Date(Date.UTC(2026, 11, 14, h));
  const base = { cal: { id: "main" }, subject: "S", session: "k" };
  const whole = { ...base, key: "k", part: 0, corrected: false };
  const am = { ...base, key: "k", part: 0, corrected: true };
  const pm = { ...base, key: "k|1", part: 1, corrected: true };
  const W = { s: at(6), e: at(11) }, A = { s: at(6), e: at(8) }, P = { s: at(9), e: at(10) };

  // Entier, puis découpé : un seul relevé, modifiable depuis chaque créneau.
  let list = setRecord([], whole, "unjustified", W);
  assert.equal(findRecord(list, pm, P.s).id, "k");
  list = setRecord(list, pm, "justified", P);
  assert.deepEqual([list.length, totals(list).justified], [1, 5 * H]);

  // Par créneau, puis entier : le relevé entier remplace les autres.
  list = setRecord(setRecord([], am, "present", A), pm, "unjustified", P);
  assert.deepEqual([list.length, totals(list).total], [2, 1 * H]);
  list = setRecord(list, whole, "unjustified", W);
  assert.deepEqual([list.length, totals(list).total], [1, 5 * H]);
});

test("ajout manuel : durée, matière facultative, motif jamais demandé", () => {
  assert.deepEqual(["2", "1,5", "1.25", "1h30", "2 h", "12"].map(parseHours), [2, 1.5, 1.25, 1.5, 2, 12]);
  for (const bad of ["", "0", "-1", "13", "12h30", "1h75", "deux", "2 jours"]) assert.equal(parseHours(bad), null, bad);
  const start = new Date("2026-10-10T08:00:00Z");
  const r = manualRecord({ id: "x", start, hours: 1.5, status: "unjustified" });
  assert.ok(isManual(r));
  assert.deepEqual([r.id, r.subject, r.reason, r.end], ["manual|x", NO_SUBJECT, "", "2026-10-10T09:30:00.000Z"]);
  assert.equal(totals([...list, r]).unjustified, 4.5 * H);
  assert.equal(manualRecord({ id: "y", start, hours: 1, subject: " Anglais ", status: "justified" }).subject, "Anglais");
});

test("année universitaire : d'août à juillet", () => {
  assert.equal(academicYear(new Date(2026, 9, 10)).from.getFullYear(), 2026);
  assert.equal(academicYear(new Date(2027, 6, 31)).from.getFullYear(), 2026);
  assert.equal(academicYear(new Date(2027, 7, 1)).from.getFullYear(), 2027);
});

test("volume horaire : ni doublons, ni journées entières, ni autre année", () => {
  const c = (day, h1, h2, o) => ({ s: new Date(2026, 9, day, h1), e: new Date(2026, 9, day, h2), ...o });
  const old = { s: new Date(2026, 5, 1, 8), e: new Date(2026, 5, 1, 10) };
  const { ms, first, last } = courseHours([c(12, 10, 12), c(10, 8, 10), c(10, 9, 11), c(10, 8, 10), c(11, 0, 24, { allDay: true }), old], academicYear(new Date(2026, 9, 10)));
  assert.equal(ms / H, 5);
  assert.deepEqual([first.getDate(), last.getDate()], [10, 12]);
  assert.equal(courseHours([], academicYear(new Date())).ms, 0);
});

test("seuils 5 % (non justifiées) et 10 % (total)", () => {
  const level = (unjustified, justified) => quotas([rec("a", "S", 10, unjustified, "unjustified"), rec("b", "S", 11, justified, "justified"),
    rec("c", "S", 12, 9, "present")], 100 * H).map((q) => q.level).join("/");
  assert.equal(level(1, 0), "ok/ok");
  assert.equal(level(4, 0), "near/ok");
  assert.equal(level(5, 3), "near/near");   // seuil atteint, pas dépassé
  assert.equal(level(5.5, 5), "over/over");
  assert.equal(level(1, 9.5), "ok/over");   // les justifiées ne comptent que dans les 10 %
  const [five, ten] = quotas(list, 100 * H);
  assert.deepEqual([five.percent, five.limitMs / H, five.leftMs / H, ten.percent], [3, 5, 2, 4.5]);
  assert.deepEqual(quotas(list, 0), []);
});
