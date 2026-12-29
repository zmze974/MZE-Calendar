import test from "node:test";
import assert from "node:assert/strict";
import { buildIcs, lastDay } from "../src/ics-export.js";

test("cours « journée entière » : un seul jour dans l'export", () => {
  const start = new Date(2026, 11, 14), end = new Date(2026, 11, 15);
  const ics = buildIcs([{ id: "1", title: "T", start, end: lastDay(start, end), allDay: true }]);
  assert.match(ics, /DTSTART;VALUE=DATE:20261214\r\nDTEND;VALUE=DATE:20261215\r\n/);
  assert.equal(+lastDay(start, new Date(2026, 11, 17)), +new Date(2026, 11, 16));
  assert.equal(+lastDay(start, start), +start);
});
