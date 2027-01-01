import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assemble, findDate, fromEfs, fromIut, fromUniversity } from "../scripts/campus.mjs";
import { freshness, readCampus } from "../src/campus.js";
import { UNDO_MS } from "../src/undo.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const at = (d) => Date.parse(d);

test("Campus : grisé le lendemain, retiré le jour suivant", () => {
  const on = (d) => freshness("event", at("2027-02-13"), at(d));
  assert.deepEqual(["2027-02-01", "2027-02-13", "2027-02-14", "2027-02-15"].map(on), ["on", "on", "past", null]);
  const news = (d) => freshness("news", at("2026-12-01"), at(d));
  assert.deepEqual(["2026-12-30", "2026-12-31", "2027-01-01"].map(news), ["on", "past", null]);
});

test("Campus : un fichier reçu est vérifié", () => {
  const ok = { id: "a", type: "event", title: "T", summary: "S", campus: "Moufia", start: "2027-02-13", url: "https://a.fr" };
  const shipped = { version: 1, campus: "U", updatedAt: "2027-01-01", items: [ok] };
  for (const bad of [{ url: "javascript:alert(1)" }, { url: "http://a.fr" }, { start: "demain" }, { title: 3 }, { type: "x" }]) {
    assert.equal(readCampus({ ...shipped, items: [{ ...ok, ...bad }, ok] }).items.length, 1);
  }
  for (const bad of [null, [], {}, { version: 2, items: [ok] }, { ...shipped, items: [{}] }]) assert.equal(readCampus(bad), null);
});

test("Campus : dates lues dans le texte", () => {
  const d = (text, published = "2026-12-08") => findDate(text, published);
  assert.deepEqual(d("le samedi 13 février 2027 De 09h00 à 14h00 – Moufia"), { start: "2027-02-13T09:00:00+04:00", end: "2027-02-13T14:00:00+04:00" });
  assert.deepEqual(d("candidatez avant le 15 février 2027."), { start: "2027-02-15", deadline: true });
  assert.deepEqual(d("vendredi 13 novembre (8h-17h)", "2026-11-10"), { start: "2026-11-13T08:00:00+04:00", end: "2026-11-13T17:00:00+04:00" });
  assert.deepEqual(d("du 21 septembre au 1er décembre 2026", "2026-09-21"), { start: "2026-09-21", end: "2026-12-01" });
  assert.deepEqual(d("du 20 décembre au 5 janvier"), { start: "2026-12-20", end: "2027-01-05" });
  assert.deepEqual(d("le 5 janvier"), { start: "2027-01-05" }, "sans année : celle d'après la publication");
  assert.deepEqual(d("la loi du 6 novembre 2025, puis le 31 février, rendez-vous le 16 décembre"), { start: "2026-12-16" });
  assert.equal(d("bientôt"), null);
});

test("Campus : université, IUT et EFS", () => {
  const post = (id, link, content, categories) => ({ id, link, date: "2026-12-08T10:00:00", title: { rendered: "L&rsquo;info" }, excerpt: { rendered: "<p>R&#233;sumé</p>" }, content: { rendered: content }, categories });
  const univ = fromUniversity([post(1, "https://u/agenda/a/", "le 9 janvier 2027 au Tampon", [8]), post(2, "https://u/agenda/b/", "sans date", [8]), post(3, "https://u/p/", "le 9 janvier", [9]), post(4, "https://u/q/", "x", [94])],
    [{ id: 8, name: "Agenda" }, { id: 9, name: "Vie étudiante" }, { id: 94, name: "Avis de publicité" }]);
  assert.deepEqual(univ.map((x) => [x.id, x.type, x.start, x.campus]), [["univ-1", "event", "2027-01-09", "Tampon"], ["univ-3", "news", "2026-12-08", "Université"]]);
  assert.deepEqual([univ[0].title, univ[0].summary], ["L’info", "Résumé"]);

  const iut = fromIut("<item><title>Forum</title><link>https://iut.univ-reunion.fr/actu/forum</link><description><![CDATA[<p>Jeudi 14 janvier</p>]]></description><pubDate>Mon, 04 Jan 2027 08:00:00 +0400</pubDate></item>");
  assert.deepEqual(iut.map((x) => [x.id, x.type, x.start]), [["iut-forum", "event", "2027-01-14"]]);

  const day = (date, children = []) => ({ date: `${date}T00:00:00`, morningStartTime: "09:00:00", morningEndTime: "14:00:00", afternoonStartTime: null, afternoonEndTime: null, isPublic: true, isPublishable: true, urlBlood: "efs.link/abc", children });
  const site = (name, collections) => ({ name, convocationLabel: name, fullAddress: "", postCode: "97490", groupCode: "S1", collections });
  const efs = fromEfs([{ samplingLocationCollections: [site("CAMPUS NORD - MOUFIA", [day("2027-02-02", [day("2027-02-03")]), day("2027-03-31")]), site("CENTRE COMMERCIAL", [day("2027-02-02")]), site("CAMPUS PROFESSIONNEL OI", [day("2027-02-02")])] }]);
  assert.deepEqual(efs.map((x) => [x.start.slice(0, 10), x.end.slice(0, 10), x.campus, x.url]), [["2027-02-02", "2027-02-03", "Moufia", "https://efs.link/abc"], ["2027-03-31", "2027-03-31", "Moufia", "https://efs.link/abc"]]);

  const all = assemble([...univ, ...efs, ...efs], "2027-01-12");
  assert.deepEqual(all.items.map((x) => x.id), ["efs-S1-2027-02-02", "efs-S1-2027-03-31"], "le passé est retiré, rien n'est doublé");
  assert.equal(readCampus(all).items.length, 2);
});

test("Annuler : la barre dure aussi longtemps que le bouton", () => {
  const times = [...read("src/styles.css").matchAll(/animation: toast-time (\d+)s/g)].map((m) => m[1] * 1000);
  assert.deepEqual(times, [UNDO_MS, UNDO_MS]);
});
