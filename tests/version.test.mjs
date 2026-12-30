import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Sous Windows, git écrit les fins de ligne en CRLF.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("même version partout", () => {
  const { version } = JSON.parse(read("package.json"));
  assert.equal(JSON.parse(read("src-tauri/tauri.conf.json")).version, version);
  assert.ok(read("src-tauri/Cargo.toml").includes(`\nversion = "${version}"`));
  assert.ok(read("src/app.js").includes(`const VERSION = "${version}"`));
  assert.ok(read("src/index.html").includes(`Meridian v${version}`));
});

test("HTML : un seul point d'entrée, aucun style en ligne, aucun DSN", () => {
  for (const f of ["app.js", "platform.js", "web-backend.js", "web-download.js", "transfer.js", "diagnostics.js"]) {
    const code = read(`src/${f}`);
    assert.doesNotMatch(code, /\.innerHTML\s*\+?=|insertAdjacentHTML|document\.write|\beval\(|new Function/, f);
    assert.doesNotMatch(code, /(?<!-)\bstyle="/, f);
  }
  assert.match(read("src/config.js"), /SENTRY_DSN = "";\nexport const ICS_PROXY_URL = "";/);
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
  assert.doesNotMatch(read("src/index.html"), /mze-calendar/);
  const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
  assert.equal(conf.productName, "Meridian");
  assert.equal(conf.identifier, "io.github.zmze974.meridian");
  // Code de mise à jour du .msi de MZE Calendar : le changer installerait Meridian en double.
  assert.equal(conf.bundle.windows.wix.upgradeCode, "7293f654-ab9e-5806-875b-ee69d0ec21d7");
});

test("publication : actions figées, .msi seul, clé Android isolée, rien de public avant la fin", () => {
  const flows = Object.fromEntries(readdirSync(new URL("../.github/workflows/", import.meta.url)).map((f) => [f, read(`.github/workflows/${f}`)]));
  for (const [f, text] of Object.entries(flows)) {
    for (const [, ref] of text.matchAll(/uses: (\S+)/g)) assert.match(ref, /^\.\/|@[0-9a-f]{40}$/, `${f} : ${ref}`);
    assert.doesNotMatch(text, /nsis|\.exe\b|secrets: inherit/i, f);
  }
  assert.deepEqual(JSON.parse(read("src-tauri/tauri.conf.json")).bundle.targets, ["msi"]);
  const [build, sign] = flows["build-android.yml"].split(/^ {2}sign:$/m);
  assert.doesNotMatch(build, /secrets\.ANDROID/);
  assert.doesNotMatch(sign, /checkout|npm |cargo |tauri /);
  const release = flows["release.yml"];
  assert.ok(release.includes("needs: [check, windows, android]"));
  assert.ok(release.indexOf("--draft\n") > 0 && release.indexOf("--draft\n") < release.indexOf("--draft=false"));
  assert.doesNotMatch(read("README.md") + read("CHANGELOG.md"), /\.exe\b/);
});

test("démarrage : une lecture ratée n'est jamais remplacée par une liste vide", () => {
  const app = read("src/app.js");
  for (const name of ["settings", "homework", "absences"]) assert.equal(app.match(new RegExp(`invoke\\("load_${name}"\\)`, "g")).length, 1);
  const store = app.slice(app.indexOf("async function readStore"), app.indexOf("const isDamaged"));
  assert.ok(["settings", "homework", "absences"].every((n) => store.includes(`load_${n}`)) && store.includes("throw err"));
  assert.ok(read("src-tauri/src/lib.rs").includes('const DAMAGED: &str = "Fichier abîmé"') && app.includes('startsWith("Fichier abîmé")'));
});
