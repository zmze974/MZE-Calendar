import test from "node:test";
import assert from "node:assert/strict";
import { bySubject, filterRecords, findRecord, makeRecord, setRecord, totals } from "../src/absences.js";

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
