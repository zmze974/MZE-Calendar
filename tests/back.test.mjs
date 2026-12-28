import test from "node:test";
import assert from "node:assert/strict";
import { createBack, watchHistory } from "../src/back.js";

function setup(options = {}) {
  let fire = null;
  const s = { dialogs: 0, tab: "schedule", log: [] };
  const handlers = {
    closeTop: () => (s.dialogs ? (s.dialogs--, true) : false),
    goHome: () => (s.tab !== "schedule" ? ((s.tab = "schedule"), true) : false),
    warn: (n) => s.log.push(n),
    quit: () => s.log.push("quit"),
    timers: { setTimeout: (f) => { fire = f; return 1; }, clearTimeout: () => { fire = null; } },
    ...options,
  };
  return { s, handlers, press: createBack(handlers), expire: () => { const f = fire; fire = null; f?.(); }, pending: () => !!fire };
}

test("retour : fenêtre, puis emploi du temps, puis sortie au 3e appui", () => {
  const { s, press } = setup();
  Object.assign(s, { dialogs: 2, tab: "absences" });
  assert.deepEqual([press(), press(), press()], ["handled", "handled", "handled"]);
  assert.deepEqual([s.dialogs, s.tab, s.log], [0, "schedule", []]);
  assert.deepEqual([press(), press(), press()], ["warn", "warn", "quit"]);
  assert.deepEqual(s.log, [2, 1, "quit"]);
});

test("retour : le compteur repart à zéro après le délai ou une autre action", () => {
  const { s, press, expire, pending } = setup();
  press(); press(); expire();
  assert.equal(press(), "warn");
  s.dialogs = 1;
  assert.equal(press(), "handled");
  assert.equal(pending(), false);
  assert.deepEqual([press(), press(), press()], ["warn", "warn", "quit"]);
  assert.deepEqual(s.log, [2, 1, 2, 2, 1, "quit"]);
});

/** Historique minimal : `pressBack` renvoie false quand la page est quittée. */
function fakeWindow() {
  const on = {}, entries = [null];
  let i = 0;
  const move = (n) => { if (i + n < 0 || i + n >= entries.length) return false; i += n; on.popstate?.({ state: entries[i] }); return true; };
  return {
    history: {
      get state() { return entries[i]; },
      replaceState: (s) => { entries[i] = s; },
      pushState: (s) => { entries.length = ++i; entries.push(s); },
      go: (n) => queueMicrotask(() => move(n)),
    },
    addEventListener: (type, f) => { on[type] = f; },
    size: () => entries.length,
    async pressBack() { const stayed = move(-1); await null; await null; return stayed; },
  };
}

test("retour web : l'historique ne grandit pas et la sortie reste possible", async () => {
  const win = fakeWindow(), { s, handlers, expire } = setup();
  watchHistory(win, 2, handlers);
  for (let n = 0; n < 50; n++) { s.dialogs = 1; assert.equal(await win.pressBack(), true); }
  s.tab = "campus";
  await win.pressBack();
  assert.deepEqual([s.tab, win.size(), win.history.state.back, s.log], ["schedule", 3, 2, []]);
  await win.pressBack(); await win.pressBack(); expire(); await null; await null;
  assert.equal(win.history.state.back, 2);
  assert.deepEqual([await win.pressBack(), await win.pressBack(), await win.pressBack()], [true, true, false]);
  assert.deepEqual(s.log, [2, 1, 2, 1]);
  watchHistory(win, 2, handlers); // rechargement
  assert.equal(win.size(), 3);
});
