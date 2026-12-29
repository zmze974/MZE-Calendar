import test from "node:test";
import assert from "node:assert/strict";
import { bySubject, courseHours, currentSemester, filterRecords, findRecord, isManual, makeRecord, manualRecord, NO_SUBJECT, parseHours, quotas, semesters, setRecord, totals } from "../src/absences.js";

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

test("semestres : aucun jour oublié, août ouvre une nouvelle année", () => {
  const id = (y, m, d) => currentSemester(new Date(y, m - 1, d)).id;
  assert.deepEqual([id(2026, 8, 17), id(2026, 12, 15), id(2027, 1, 18), id(2027, 6, 30), id(2027, 8, 1)], ["2026-1", "2026-1", "2026-2", "2026-2", "2027-1"]);
  const [s1, s2] = semesters(new Date(2026, 9, 10));
  assert.equal(+s1.to, +s2.from);
});

test("seuils par semestre : 427 h donnent 21 h 21 et 42 h 42", () => {
  const [s1, s2] = semesters(new Date(2027, 2, 1));
  const c = (y, m, d, h1, h2) => ({ s: new Date(y, m - 1, d, h1), e: new Date(y, m - 1, d, h2) });
  const courses = [c(2026, 10, 12, 8, 12), c(2027, 1, 20, 8, 10), c(2027, 6, 17, 8, 11)];
  assert.deepEqual([courseHours(courses, s1).ms / H, courseHours(courses, s2).ms / H], [4, 5]);
  const [five, ten] = quotas([rec("a", "S", 10, 2, "unjustified")], 427 * H);
  assert.deepEqual([five.limitMs, ten.limitMs].map((ms) => Math.round(ms / 60_000)), [21 * 60 + 21, 42 * 60 + 42]);
  assert.equal(five.percent.toFixed(1), "0.5");
});

test("toute la journée : durée exacte, un seul créneau ne compte que lui", () => {
  const c = (id, h1, h2) => ({ key: id, session: id, cal: { id: "main" }, subject: id, s: new Date(2026, 9, 12, h1), e: new Date(2026, 9, 12, h2) });
  const day = [c("a", 8, 10), c("b", 10, 12), c("c", 13, 14), c("autre groupe", 8, 10)];
  const add = (list) => list.reduce((l, x) => setRecord(l, x, "unjustified", x), []);
  const all = { from: -Infinity, to: Infinity };
  assert.equal(courseHours(day, all).ms, 5 * H);
  assert.equal(totals(add(day)).total, 5 * H);
  assert.equal(totals(add([day[1]])).total, 2 * H);
  const free = manualRecord({ id: "x", start: new Date(2026, 9, 12, 12), hours: 2, status: "unjustified" });
  assert.equal(totals([free]).total, 2 * H);
  assert.equal(totals([...add(day), free]).total, 7 * H);
});

test("volume horaire : ni doublons, ni journées entières, ni autre année", () => {
  const c = (day, h1, h2, o) => ({ s: new Date(2026, 9, day, h1), e: new Date(2026, 9, day, h2), ...o });
  const old = { s: new Date(2026, 5, 1, 8), e: new Date(2026, 5, 1, 10) };
  const { ms, first, last } = courseHours([c(12, 10, 12), c(10, 8, 10), c(10, 9, 11), c(10, 8, 10), c(11, 0, 24, { allDay: true }), old], semesters(new Date(2026, 9, 10))[0]);
  assert.equal(ms / H, 5);
  assert.deepEqual([first.getDate(), last.getDate()], [10, 12]);
  assert.equal(courseHours([], currentSemester(new Date())).ms, 0);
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

test("changement de fuseau : le cours garde son absence, sans la compter deux fois", () => {
  const at = (h) => new Date(Date.UTC(2026, 11, 14, h));
  const course = (start, part = "") => ({ cal: { id: "main" }, subject: "S", session: `main|u|${start}`, key: `main|u|${start}${part}`, part: part ? 1 : 0, corrected: !!part });
  const reunion = course("2026-12-14T08:00:00+04:00"), paris = course("2026-12-14T05:00:00+01:00"), utc = course("2026-12-14T04:00:00Z");
  const list = setRecord([], reunion, "unjustified", { s: at(4), e: at(6) });
  assert.equal(findRecord(list, paris, at(4)), list[0]);
  assert.equal(findRecord(list, utc, at(4)), list[0]);
  assert.equal(setRecord(list, paris, "justified", { s: at(4), e: at(6) }).length, 1);
  assert.equal(findRecord(list, course("2026-12-15T05:00:00+01:00"), at(28)), undefined);
  assert.equal(findRecord(list, course("2026-12-14T08:00:00+01:00"), at(7)), list[0]); // agenda sans fuseau : même heure écrite
  const slot = course("2026-12-14T05:00:00+01:00", "|1");
  assert.equal(findRecord(list, slot, at(5)), list[0]);
  const bySlot = setRecord([], course("2026-12-14T08:00:00+04:00", "|1"), "unjustified", { s: at(5), e: at(6) });
  assert.equal(setRecord(bySlot, paris, "unjustified", { s: at(4), e: at(6) }).length, 1);
});
