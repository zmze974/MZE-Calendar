import test from "node:test";
import assert from "node:assert/strict";
import { mergeList, mergeSettings } from "../src/merge.js";

const h = (id, text = id) => ({ id, text });
const ids = (list) => list.map((x) => x.id).join("");

test("deux onglets : les ajouts, modifications et suppressions des deux sont gardés", () => {
  const base = [h("a"), h("b"), h("c")];
  const stored = [h("a", "modifié là-bas"), h("c"), h("d")]; // l'autre onglet : a modifié, b supprimé, d ajouté
  const mine = [h("a"), h("b"), h("e")]; // ici : c supprimé, e ajouté
  const out = mergeList(base, mine, stored);
  assert.equal(ids(out), "ade");
  assert.equal(out[0].text, "modifié là-bas");
});

test("un seul onglet : la liste est enregistrée telle quelle, une suppression annulée revient à sa place", () => {
  const base = [h("a"), h("b")];
  assert.equal(ids(mergeList(base, [h("a")], base)), "a");
  assert.equal(ids(mergeList([h("a")], base, [h("a")])), "ab");
  assert.equal(ids(mergeList([], [h("a")], [])), "a");
});

test("modifié ici, supprimé ailleurs : dans le doute, on garde", () => {
  assert.equal(ids(mergeList([h("a")], [h("a", "x")], [])), "a");
  assert.equal(ids(mergeList([h("a"), h("b")], [h("a"), h("b")], [h("b")])), "b");
});

test("réglages : chaque onglet ne change que ce qu'il a touché", () => {
  const base = { theme: "dark", lowData: false, calendars: [h("main")] };
  const out = mergeSettings(base, { ...base, theme: "light" }, { ...base, lowData: true, calendars: [h("main"), h("ami")] });
  assert.deepEqual([out.theme, out.lowData, ids(out.calendars)], ["light", true, "mainami"]);
});
