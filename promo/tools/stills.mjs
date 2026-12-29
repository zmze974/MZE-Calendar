// node tools/stills.mjs <dossier> <temps…> : images fixes aux temps musicaux donnés
import { bundle } from "@remotion/bundler"; import { selectComposition, renderStill, openBrowser } from "@remotion/renderer"; import { readFileSync } from "fs";
const [out, ...beats] = process.argv.slice(2), m = JSON.parse(readFileSync("src/music.json"));
const browserExecutable = process.env.CHROME; const serveUrl = await bundle({ entryPoint: "src/index.jsx" });
const puppeteerInstance = await openBrowser("chrome", { browserExecutable }); const composition = await selectComposition({ serveUrl, id: "Reel", puppeteerInstance, browserExecutable });
const q = [...beats]; await Promise.all([0, 1, 2, 3].map(async () => { for (let b; (b = q.shift()); ) await renderStill({ serveUrl, composition, frame: Math.round(b * m.beat * 60), output: `${out}/b${String(b).padStart(5, "0")}.png`, puppeteerInstance, browserExecutable, scale: 0.4, onBrowserLog: (l) => l.type === "error" && console.log(l.text) }); }));
await puppeteerInstance.close({ silent: true });
