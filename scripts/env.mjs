// Lit une valeur dans l'environnement (GitHub Actions) ou dans .env.
import { readFileSync } from "node:fs";

export function env(name) {
  if (process.env[name]) return process.env[name].trim();
  try {
    const line = readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, "") ?? "";
  } catch { return ""; }
}
