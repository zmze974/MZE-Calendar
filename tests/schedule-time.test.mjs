import test from "node:test";
import assert from "node:assert/strict";
import { buildCourses, setZone, toInstant, wall, followDay } from "../src/schedule-time.js";

const cal = { id: "main", url: "https://emploidutemps.univ-reunion.fr/cal" };
const other = { id: "x", url: "https://ade.univ-lyon.fr/cal" };
const raw = (o = {}) => ({ uid: "1", subject: "R3.15", location: "A", details: [], allDay: false,
  start: "2026-12-14T04:00:00Z", end: "2026-12-14T08:00:00Z", slots: [[600, 710], [800, 855]], ...o });
const hm = (d) => `${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const show = (list) => list.map((c) => `${hm(c.s)}-${hm(c.e)}`);

test("heure de La Réunion, quel que soit l'appareil", () => {
  setZone("reunion");
  assert.equal(hm(wall("2026-07-14T21:30:00Z")), "15 01:30");
  assert.equal(toInstant(wall("2026-07-14T21:30:00Z")).toISOString(), "2026-07-14T21:30:00.000Z");
  assert.deepEqual(show(buildCourses(cal, [raw()])), ["14 08:00-14 12:00"]);
});

test("découpe les créneaux et garde la pause du midi", () => {
  setZone("reunion");
  const list = buildCourses(cal, [raw()], { fixTimes: true });
  assert.deepEqual(show(list), ["14 10:00-14 11:50", "14 13:20-14 14:15"]);
  assert.equal(list[0].session, list[1].session);
  assert.notEqual(list[0].key, list[1].key);
});

test("en heure locale, les heures écrites restent celles de l'établissement", () => {
  setZone("local");
  const [a] = buildCourses(cal, [raw()], { fixTimes: true });
  assert.equal(a.s.toISOString(), "2026-12-14T06:00:00.000Z");
  const [b] = buildCourses(other, [raw()], { fixTimes: true });
  assert.equal(hm(b.s).slice(3), "10:00");
});

test("un événement par créneau avec la même description : pas de doublon", () => {
  setZone("reunion");
  const list = buildCourses(cal, [raw(), raw({ uid: "2", start: "2026-12-14T09:00:00Z", end: "2026-12-14T10:00:00Z" })], { fixTimes: true });
  assert.equal(list.length, 2);
});

test("horaire déjà juste, ancien cache et journée entière : rien ne change", () => {
  setZone("reunion");
  const same = buildCourses(cal, [raw({ slots: [[480, 720]] })], { fixTimes: true });
  assert.equal(same[0].corrected, false);
  assert.equal(buildCourses(cal, [raw({ slots: undefined })], { fixTimes: true }).length, 1);
  const day = buildCourses(cal, [raw({ allDay: true, start: "2026-12-14T00:00:00+10:00", end: "2026-12-15T00:00:00+10:00" })], { fixTimes: true });
  assert.deepEqual(show(day), ["14 00:00-15 00:00"]);
});

test("heure sans fuseau : affichée telle qu'écrite", () => {
  setZone("reunion");
  assert.deepEqual(show(buildCourses(cal, [raw({ floating: true, start: "2026-12-14T08:00:00+01:00", end: "2026-12-14T12:00:00+01:00", slots: [] })])), ["14 08:00-14 12:00"]);
});

test("après minuit, la vue suit le jour, sauf si un autre jour est ouvert", () => {
  const [mon, tue, fri] = [14, 15, 18].map((d) => new Date(2026, 11, d));
  assert.equal(followDay(mon, mon, tue), tue);
  assert.equal(followDay(fri, mon, tue), fri);
});
