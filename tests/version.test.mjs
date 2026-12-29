import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("même version partout", () => {
  const { version } = JSON.parse(read("package.json"));
  assert.equal(JSON.parse(read("src-tauri/tauri.conf.json")).version, version);
  assert.ok(read("src-tauri/Cargo.toml").includes(`\nversion = "${version}"`));
  assert.ok(read("src/app.js").includes(`const VERSION = "${version}"`));
  assert.ok(read("src/index.html").includes(`Meridian v${version}`));
});

test("HTML : un seul point d'entrée, aucun style en ligne, aucun DSN", () => {
  for (const f of ["app.js", "platform.js", "web-backend.js", "transfer.js", "diagnostics.js"]) {
    const code = read(`src/${f}`);
    assert.doesNotMatch(code, /\.innerHTML\s*\+?=|insertAdjacentHTML|document\.write|\beval\(|new Function/, f);
    assert.doesNotMatch(code, /(?<!-)\bstyle="/, f);
  }
  assert.match(read("src/config.js"), /SENTRY_DSN = "";/);
});

test("HTML : toutes les balises et tous les attributs des gabarits sont autorisés", () => {
  const [tags, attrs] = [...read("src/dom.js").matchAll(/new Set\(\[([\s\S]*?)\]\)/g)].map((m) => new Set(m[1].match(/"[^"]+"/g).map((x) => x.slice(1, -1))));
  const code = read("src/app.js");
  for (const [, tag] of code.matchAll(/<([a-z][a-z0-9]*)[\s>/]/g)) assert.ok(tags.has(tag), `balise ${tag}`);
  for (const [, name] of code.matchAll(/ ([a-zA-Z][\w-]*)="/g)) assert.ok(attrs.has(name.toLowerCase()) || /^(aria|data)-/.test(name), `attribut ${name}`);
});

test("appareil photo : demandé seulement par le scan, jamais à l'ouverture", () => {
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /getUserMedia/);
  assert.doesNotMatch(app, /^import .*qr-scan/m);
  assert.equal(app.match(/scanCamera\(/g).length, 1);
  assert.match(app, /data-scan\]"\)\) \{\s+btn\.addEventListener\("click"/);
});

test("nom : l'ancien ne s'affiche plus nulle part", () => {
  for (const f of ["src/index.html", "src/app.js", "src/transfer.js", "src/diagnostics.js", "src/ics-export.js", "web/privacy.html", "web/manifest.webmanifest", "scripts/build-web.mjs", "src-tauri/tauri.conf.json"]) {
    assert.doesNotMatch(read(f), /MZE Calendar/, f);
  }
  const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
  assert.equal(conf.productName, "Meridian");
  assert.equal(conf.identifier, "io.github.zmze974.meridian");
  // Code de mise à jour du .msi de MZE Calendar : le changer installerait Meridian en double.
  assert.equal(conf.bundle.windows.wix.upgradeCode, "7293f654-ab9e-5806-875b-ee69d0ec21d7");
});
