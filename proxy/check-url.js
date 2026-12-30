// Adresses acceptées par le relais. Séparé du Worker pour être testé avec `npm test`.

const MAX_URL = 2048;
const PORTS = new Set(["", "80", "443", "8080", "8443"]);
const PRIVATE_NAMES = /(^|\.)(localhost|local|localdomain|internal|intranet|private|lan|home|corp|arpa|test|invalid|onion)$/;

/**
 * Adresse à télécharger, ou null si elle est refusée.
 * Toute adresse IP est refusée, publique ou non : un agenda a toujours un nom de domaine. `URL` ramène
 * d'abord les écritures détournées (0x7f.1, 2130706433, 127。0。0。1…) à leur forme normale.
 */
export function checkUrl(raw) {
  if (typeof raw !== "string" || !raw || raw.length > MAX_URL) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || !PORTS.has(url.port)) return null;
  const host = url.hostname.replace(/\.$/, "");
  if (host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  if (!host.includes(".") || PRIVATE_NAMES.test(host)) return null;
  url.hash = "";
  return url;
}

/** Site publié, et serveur local pendant le développement. */
export const isAllowedOrigin = (origin) => origin === "https://zmze974.github.io" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin ?? "");
