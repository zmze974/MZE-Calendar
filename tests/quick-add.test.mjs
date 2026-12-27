import test from "node:test";
import assert from "node:assert/strict";
import { parseDay, parseQuick } from "../src/quick-add.js";

const today = new Date(2026, 11, 28); // lundi
const subjects = ["R3.15 Réseaux avancés", "R3.10 Gestion d'un système de bases de données", "SAÉ 1.01 Implémentation d'un besoin", "Anglais", "R1.01 Initiation au développement"]
  .map((subject) => ({ subject }));
const parse = (s) => { const r = parseQuick(s, { today, subjects }); return [r.match?.subject.split(" ").slice(0, 2).join(" ") ?? null, r.day, r.text]; };

test("matière, date et titre", () => {
  const cases = {
    "R315 vendredi TP Wireshark": ["R3.15 Réseaux", "2027-01-01", "TP Wireshark"],
    "r3.15 TP Wireshark pour le 12/01": ["R3.15 Réseaux", "2027-01-12", "TP Wireshark"],
    "sae 101 demain : rapport final": ["SAÉ 1.01", "2026-12-29", "Rapport final"],
    "anglais lundi vocabulaire unit 3": ["Anglais", "2027-01-04", "Vocabulaire unit 3"],
    "Réviser réseaux vendredi 8 janvier": ["R3.15 Réseaux", "2027-01-08", "Réviser"],
    "bases données après-demain exo 4": ["R3.10 Gestion", "2026-12-30", "Exo 4"],
    "dans 2 semaines rendre le projet": [null, "2027-01-11", "Rendre le projet"],
    "R315 TP Wireshark": ["R3.15 Réseaux", null, "TP Wireshark"],
    "Finir l'exercice 1er mars 2027": [null, "2027-03-01", "Finir l'exercice"],
    "R999 truc": [null, null, "R999 truc"],
    "": [null, null, ""],
  };
  for (const [input, expected] of Object.entries(cases)) assert.deepEqual(parse(input), expected, input);
});

test("dates impossibles laissées dans le titre", () => {
  assert.deepEqual(parse("anglais 31/02 exo"), ["Anglais", null, "31/02 exo"]);
  assert.equal(parseDay("2027-02-30"), null);
  assert.equal(parseDay(20270230), null);
});
