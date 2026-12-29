// À lancer après « tauri android init » : le projet Android généré laisse Google
// sauvegarder les données de l'application sur Drive. Ici, tout reste sur l'appareil.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../src-tauri/gen/android/app/src/main/", import.meta.url));
const path = `${main}AndroidManifest.xml`;
let xml = readFileSync(path, "utf8");
xml = xml.replace(/\s+android:(allowBackup|dataExtractionRules|fullBackupContent)="[^"]*"/g, "");
if (xml.split("<application").length !== 2) throw new Error("AndroidManifest.xml : <application> introuvable");
xml = xml.replace("<application", '<application\n        android:allowBackup="false"\n        android:dataExtractionRules="@xml/data_extraction_rules"');
// Scanner de QR code : autorisation demandée au moment du scan, appareil photo facultatif.
if (!xml.includes("android.permission.CAMERA")) {
  xml = xml.replace("<application", '<uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />\n\n    <application');
}
// Le modèle Tauri se déclare aussi pour les téléviseurs : l'application n'est pas prévue pour.
xml = xml.replace(/\s*<!--[^>]*TV[^>]*-->/g, "").replace(/\s*<(category|uses-feature)[^>]*android\.(software\.leanback|intent\.category\.LEANBACK_LAUNCHER)"[^>]*\/>/g, "");
if (/leanback/i.test(xml)) throw new Error("AndroidManifest.xml : déclaration TV encore présente");
writeFileSync(path, xml);

const domains = ["root", "file", "database", "sharedpref", "external"].map((d) => `        <exclude domain="${d}" path="." />`).join("\n");
mkdirSync(`${main}res/xml`, { recursive: true });
writeFileSync(`${main}res/xml/data_extraction_rules.xml`, `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
${domains}
    </cloud-backup>
    <device-transfer>
${domains}
    </device-transfer>
</data-extraction-rules>
`);

const forbidden = xml.match(/android\.permission\.(?!(?:INTERNET|CAMERA)")[A-Z_]+|com\.google\.android\.gms\.permission\.AD_ID/g);
if (forbidden) throw new Error(`Permission inattendue : ${forbidden.join(", ")}`);
console.log("Android : sauvegarde cloud désactivée, permissions INTERNET et CAMERA (scan) seulement.");
