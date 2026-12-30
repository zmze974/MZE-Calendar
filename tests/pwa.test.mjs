import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canReload } from "../src/update.js";

const web = new URL("../web/", import.meta.url);
const SITE = "https://zmze974.github.io/Meridian/";
const manifest = JSON.parse(readFileSync(new URL("manifest.webmanifest", web), "utf8"));

test("manifeste : tout reste dans le sous-dossier GitHub Pages", () => {
  for (const path of [manifest.start_url, manifest.scope, ...[...manifest.icons, ...manifest.screenshots].map((i) => i.src)]) {
    assert.doesNotMatch(path, /^(\/|[a-z]+:)/i);
    assert.ok(new URL(path, `${SITE}manifest.webmanifest`).href.startsWith(SITE), path);
  }
  // Un « id » relatif se calcule depuis la racine du domaine, commune à tous les sites du compte.
  assert.equal(manifest.id, undefined);
});

test("manifeste : images présentes, aux dimensions annoncées", () => {
  for (const { src, sizes } of [...manifest.icons, ...manifest.screenshots]) {
    const png = readFileSync(new URL(src, web));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});

test("manifeste : aperçus acceptés par Chrome, mobile et PC", () => {
  const forms = new Set();
  for (const { sizes, form_factor, label } of manifest.screenshots) {
    const [w, h] = sizes.split("x").map(Number);
    assert.ok(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) <= 2.3 * Math.min(w, h), sizes);
    assert.equal(form_factor, w > h ? "wide" : "narrow");
    assert.ok(label);
    forms.add(form_factor);
  }
  assert.deepEqual([...forms].sort(), ["narrow", "wide"]);
  assert.ok(manifest.description.length <= 132);
});

test("mise à jour : activée sans attendre, rechargée seulement quand rien n'est en cours", () => {
  assert.match(readFileSync(new URL("sw.js", web), "utf8"), /addAll\([\s\S]*?\.then\(\(\) => self\.skipWaiting\(\)\)/);
  const idle = { dialog: false, typed: false, message: false, picking: false, touched: false, hidden: false, age: 3000 };
  assert.ok(canReload(idle));
  assert.ok(canReload({ ...idle, touched: true, hidden: true, age: 1e6 }));
  assert.ok(!canReload({ ...idle, touched: true }));
  assert.ok(!canReload({ ...idle, age: 60_000 }));
  for (const busy of ["dialog", "typed", "message", "picking"]) assert.ok(!canReload({ ...idle, hidden: true, [busy]: true }), busy);
});
