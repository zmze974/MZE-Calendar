import test from "node:test";
import assert from "node:assert/strict";
import { manualRecord } from "../src/absences.js";
import { createAutoBackup } from "../src/auto-backup.js";
import { makeBackup, mergeBackup, readBackup } from "../src/transfer.js";

const timers = { setTimeout: () => 1, clearTimeout() {} };

test("sauvegarde auto : changements groupés, jamais deux écritures à la fois", async () => {
  let writes = 0, active = 0, release;
  const auto = createAutoBackup({ timers, write: async () => { writes++; assert.equal(++active, 1); await new Promise((r) => { release = r; }); active--; } });
  auto.schedule(); auto.schedule(); auto.schedule();
  const done = auto.flush();
  assert.equal(writes, 1);
  auto.schedule();
  auto.flush();
  assert.equal(writes, 1); // la seconde attend la première
  release();
  await new Promise((r) => setImmediate(r));
  assert.equal(writes, 2);
  release();
  await done;
  await auto.flush();
  assert.equal(writes, 2);
  auto.schedule(); auto.cancel();
  await auto.flush();
  assert.equal(writes, 2);
});

test("sauvegarde auto : le fichier rend absences libres, devoirs, heures ajustées et agendas", () => {
  const settings = { calendars: [{ id: "main", name: "Moi", url: "https://a.fr/x.ics", color: "#0A84FF", visible: true }], periodHours: { "2026-1": 427 }, autoBackup: true };
  const absences = [manualRecord({ id: "libre", start: new Date("2026-10-10T08:00:00Z"), hours: 2, subject: "", status: "unjustified" })];
  const homework = [{ id: "h1", calendarId: "main", subject: "R3.15", text: "TP Wireshark", after: "2026-10-10T08:00:00.000Z", createdAt: "2026-10-10T08:00:00.000Z", dueDate: "2026-10-16", done: false }];
  const file = readBackup(makeBackup({ settings, homework, absences }));
  const fresh = { settings: { calendars: [], periodHours: {} }, homework: [], absences: [] };
  let n = 0;
  const out = mergeBackup(fresh, file, { newId: () => `n${n++}`, homeworkKey: (h) => h.id, preferences: true });
  assert.equal(file.ignored, 0);
  assert.equal(out.absences.length, 1);
  assert.equal(out.absences[0].start, absences[0].start);
  assert.equal(out.homework[0].text, "TP Wireshark");
  assert.deepEqual(out.settings.periodHours, { "2026-1": 427 });
  assert.equal(out.settings.calendars[0].url, "https://a.fr/x.ics");
});
