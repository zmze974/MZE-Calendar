import test from "node:test";
import assert from "node:assert/strict";
import { beforeSend, envelope, makeEvent, parseDsn, parseStack, reportText, scrub, systemName } from "../src/diagnostics.js";

const id = { version: "1.0.0", system: "Android 16", edition: "web" };
const err = (message, stack = "") => Object.assign(new TypeError(message), { stack });

test("les messages perdent tout ce qui vient des données", () => {
  const cases = {
    "Cannot read properties of undefined (reading 'cal')": "Cannot read properties of undefined (reading [texte])",
    [`Unexpected token 'D', "DUPONT Jean" is not valid JSON`]: "Unexpected token [texte], [texte] is not valid JSON",
    "Failed to fetch https://ade.fr/x.jsp?resources=12294": "Failed to fetch [lien]",
    "webcal://ade.fr/a et moi@x.fr 12294": "[lien] et [adresse] [nombre]",
    "Matière « Droit": "Matière [texte]",
    "ligne 1\nDUPONT": "ligne 1",
  };
  for (const [input, out] of Object.entries(cases)) assert.equal(scrub(input), out);
});

test("pile d'appels de Chrome et Safari, sans chemin", () => {
  assert.deepEqual(parseStack("TypeError: x\n    at render (http://tauri.localhost/app.js:12:5)\n    at async boot (https://a.io/MZE/app.js:99:1)").map((f) => [f.function, f.filename, f.lineno]),
    [["boot", "app.js", 99], ["render", "app.js", 12]]);
  assert.deepEqual(parseStack("render@https://a.io/MZE/app.js:12:5\nhttps://a.io/MZE/app.js:3:1").map((f) => [f.function, f.filename, f.lineno]),
    [["?", "app.js", 3], ["render", "app.js", 12]]);
});

test("beforeSend bloque liens et textes de l'utilisateur", () => {
  const ok = makeEvent(err("x is not a function", "at f (https://a.io/app.js:1:2)"), id);
  assert.equal(beforeSend(ok, ["Anglais", null, "TD"]), ok);
  const withMessage = (value) => { const e = structuredClone(ok); e.exception.values[0].value = value; return e; };
  for (const bad of ["https://ade.fr", "agenda.ics", "webcal:x"]) assert.equal(beforeSend(withMessage(bad)), null, bad);
  assert.equal(beforeSend(withMessage("reseaux avances introuvable"), ["Réseaux avancés"]), null);
  assert.doesNotMatch(JSON.stringify(ok), /a\.io/);
});

test("sans DSN valide, aucune adresse d'envoi", () => {
  for (const bad of ["", undefined, "http://0123456789abcdef@s.io/1", "https://s.io/1"]) assert.equal(parseDsn(bad), null);
  assert.equal(parseDsn("https://0123456789abcdef@o1.sentry.io/42").url, "https://o1.sentry.io/api/42/envelope/?sentry_key=0123456789abcdef&sentry_version=7");
  assert.equal(envelope(makeEvent(err("x"), id)).trim().split("\n").map((l) => JSON.parse(l)).length, 3);
});

test("système et texte du diagnostic", () => {
  assert.equal(systemName("Mozilla/5.0 (Linux; Android 16; SM-S931B Build/X)"), "Android 16");
  assert.equal(systemName("Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X)"), "iOS 19");
  const text = reportText({ ...id, screen: "1", language: "fr", timeZone: "Indian/Reunion", sync: "ok", settings: { timezone: "local", theme: "dark", calendars: [{ url: "https://ade.fr" }] },
    counts: { calendars: 1, courses: 2, homework: 3, absences: 4 }, errors: [makeEvent(err("boum", "at f (https://a.io/app.js:1:2)"), id)] });
  assert.match(text, /TypeError : boum \(app\.js:1\)/);
  assert.doesNotMatch(text, /ade|https/);
});
