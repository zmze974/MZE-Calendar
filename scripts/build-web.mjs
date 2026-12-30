// Construit la version web dans dist-web/ : src/ + web/, balises PWA et Service Worker.
import { createHash } from "node:crypto";
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDsn } from "../src/diagnostics.js";
import { env } from "./env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "dist-web");
rmSync(out, { recursive: true, force: true });
cpSync(join(root, "src"), out, { recursive: true });
cpSync(join(root, "web"), out, { recursive: true });
cpSync(join(root, "LICENSE"), join(out, "LICENSE.txt"));

const relay = env("ICS_PROXY_URL");
if (relay && !/^(https:\/\/[^\s/?#]+|http:\/\/localhost(:\d+)?)\/?$/.test(relay)) throw new Error("ICS_PROXY_URL invalide : attendu https://nom.compte.workers.dev");

// connect-src : les agendas sont hébergés par chaque établissement, à une adresse inconnue d'avance.
const CSP = `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https:${relay.startsWith("http:") ? ` ${new URL(relay).origin}` : ""}; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'`;
const head = `<meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${CSP}">
  <meta name="referrer" content="no-referrer">
  <meta name="description" content="Emploi du temps universitaire, devoirs et absences. Sans compte, sans pub, tout reste sur ton appareil.">
  <meta name="theme-color" content="#090A0C">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Meridian">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">`;
const index = join(out, "index.html");
const html = readFileSync(index, "utf8");
if (html.split('<meta charset="utf-8">').length !== 2) throw new Error("index.html : balise charset introuvable");
writeFileSync(index, html.replace('<meta charset="utf-8">', () => head));

const dsn = env("SENTRY_DSN");
if (dsn && !parseDsn(dsn)) throw new Error("SENTRY_DSN invalide : attendu https://cle@hote/numero");
writeFileSync(join(out, "config.js"), `export const SENTRY_DSN = ${JSON.stringify(dsn)};\nexport const ICS_PROXY_URL = ${JSON.stringify(relay)};\n`);
console.log(`Relais d'agendas : ${relay ? "activé" : "absent (pas de ICS_PROXY_URL)"}`);
console.log(`Rapports d'erreur : ${dsn ? "activés" : "absents (pas de SENTRY_DSN)"}`);

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join("/"))
  // Les aperçus ne servent qu'à la fenêtre d'installation : inutile de les garder hors ligne.
  .filter((f) => f !== "sw.js" && !f.startsWith("assets/screenshots/")).sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
const sw = join(out, "sw.js");
hash.update(readFileSync(sw));
// GitHub Pages sert « ./ » : l'accueil est enregistré sous cette adresse aussi.
writeFileSync(sw, readFileSync(sw, "utf8").replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("__FILES__", () => JSON.stringify(["./", ...files])));
console.log(`dist-web : ${files.length} fichiers`);
