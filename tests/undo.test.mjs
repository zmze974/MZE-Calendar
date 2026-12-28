import test from "node:test";
import assert from "node:assert/strict";
import { UNDO_MS, takeOut } from "../src/undo.js";

const list = [{ id: "a" }, { id: "b", subject: "R3.15", text: "TP", dueDate: "2027-01-08", done: true }, { id: "c" }];

test("annuler remet l'élément complet, à sa place", () => {
  const { rest, undo } = takeOut(list, "b");
  assert.deepEqual(rest.map((x) => x.id), ["a", "c"]);
  assert.deepEqual(undo(rest), list);
  assert.equal(UNDO_MS, 5000);
});

test("annuler garde ce qui a changé entre-temps et ne double rien", () => {
  const { rest, undo } = takeOut(list, "b");
  assert.deepEqual(undo([...rest, { id: "d" }]).map((x) => x.id), ["a", "b", "c", "d"]);
  assert.deepEqual(undo([]).map((x) => x.id), ["b"]);
  const again = undo(rest);
  assert.equal(undo(again), again);
  assert.equal(takeOut(list, "zz"), null);
});
