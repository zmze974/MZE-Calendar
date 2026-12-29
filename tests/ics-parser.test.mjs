import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detectType, localIso, parseCalendar, timeSlots, unescape } from "../src/ics-parser.js";

const read = (f) => readFileSync(new URL(`fixtures/${f}`, import.meta.url), "utf8");
const utc = (s) => new Date(s).toISOString().replace(".000Z", "Z");

test("même résultat que le lecteur Rust sur le fichier de référence", () => {
  const got = parseCalendar(read("agenda.ics")).map((c) => ({ ...c, start: utc(c.start), end: utc(c.end) }));
  assert.deepEqual(got, JSON.parse(read("agenda.json")));
});

test("journée entière et heure sans fuseau : la date écrite est gardée", () => {
  const [a, b] = parseCalendar("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261224\nSUMMARY:Férié\nEND:VEVENT\nBEGIN:VEVENT\nDTSTART:20261228T081500\nSUMMARY:X\nEND:VEVENT\nEND:VCALENDAR");
  assert.deepEqual([a.start.slice(0, 19), a.allDay, a.floating], ["2026-12-24T00:00:00", true, false]);
  assert.deepEqual([b.start.slice(0, 19), b.allDay, b.floating], ["2026-12-28T08:15:00", false, true]);
});

test("décalage écrit comme en Rust", () => {
  const s = localIso(new Date("2026-12-18T08:00:00Z"));
  assert.match(s, /^2026-12-1\dT\d\d:\d\d:00(Z|[+-]\d\d:\d\d)$/);
  assert.equal(+new Date(s), Date.UTC(2026, 11, 18, 8));
});

test("ce qui n'est pas un calendrier est refusé", () => {
  assert.throws(() => parseCalendar("<html>Connexion</html>"));
  assert.deepEqual(parseCalendar("BEGIN:VCALENDAR\nEND:VCALENDAR"), []);
});

test("échappement et type", () => {
  assert.equal(unescape("a\\,b\\;c\\nd\\\\e"), "a,b;c\nd\\e");
  assert.deepEqual([detectType("Groupe TP2"), detectType("Mathématiques"), detectType("constructor")], ["TP", null, null]);
});

test("horaires écrits : mêmes cas que les tests Rust", () => {
  const slots = (d) => timeSlots(d, new Date("2026-12-14T04:00:00Z"));
  for (const d of ["10h à 11h50 et 13h20 à 14h15", "TP Réseaux\nDe 10H00 à 11H50\nPuis de 13h20 à 14h15\nDUPONT Jean", "10h-11h50 / 13h20-14h15",
    "10:00 - 11:50, 13:20 – 14:15", "Le 14/12 : 13h20 à 14h15 et 10h à 11h50"]) assert.deepEqual(slots(d), [[600, 710], [800, 855]], d);
  assert.deepEqual(slots("8 heures à 10 heures"), [[480, 600]]);
  assert.deepEqual(slots("avant : 8h-10h, maintenant : 10h-12h"), [[600, 720]]);
  assert.deepEqual(slots("13h à 15h au lieu de 10h à 12h"), [[780, 900]]);
  for (const d of ["G1-TD1\nDUPONT Jean", "Salle 10-12", "Durée 2h", "(Exporté le:01/12/2026 10:00-12:00)", "Le 15/12 de 10h à 12h",
    "TD1 : 10h à 12h, TD2 : 13h à 15h", "10h à 12h et 11h à 13h", "12h à 10h", "25h à 26h", "Pause de 11h50 à 13h20",
    "10h à 12h déplacé à 14h - 16h", "Bâtiment ouvert de 7h à 19h"]) assert.deepEqual(slots(d), [], d);
});
