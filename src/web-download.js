// Version web : télécharge un agenda, directement puis par le relais (dossier proxy/) si le navigateur est bloqué.
// Sans accès au DOM (testé avec `npm test`).

import { WEB_BLOCKED } from "./transfer.js";

const TIMEOUT_MS = 20_000; // silence maximal du serveur
const TOTAL_TIMEOUT_MS = 180_000; // un réseau lent mais qui avance peut finir
export const MAX_ICS_BYTES = 20 * 1024 * 1024;

const statusError = (code) => (code === 401 || code === 403 ? `Accès refusé (${code}) : le lien a peut-être expiré.`
  : code === 404 ? "Lien introuvable (404) : vérifie l'adresse ou régénère-la."
  : code >= 500 ? `Serveur de l'établissement indisponible (${code}).` : `Réponse inattendue du serveur (${code}).`);

/** Échec annoncé par le relais : celui de l'établissement s'il est connu, sinon l'agenda reste illisible sur le web. */
function relayError(response) {
  const upstream = Number(response.headers.get("x-upstream-status"));
  if (upstream) return statusError(upstream);
  if (response.status === 413) return "Calendrier trop volumineux.";
  if (response.status === 422) return "Lien invalide : cette adresse ne renvoie pas un calendrier .ics.";
  return WEB_BLOCKED;
}

async function get(url, onProgress, relayed) {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  const totalTimer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: abort.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!response.ok) throw relayed ? relayError(response) : statusError(response.status);
    const total = Number(response.headers.get("content-length")) || null;
    const chunks = [];
    let received = 0;
    for (const reader = response.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
      chunks.push(value);
      received += value.length;
      if (received > MAX_ICS_BYTES) { abort.abort(); throw "Calendrier trop volumineux."; }
      onProgress(received, total);
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
  } catch (err) {
    if (typeof err === "string") throw err;
    if (abort.signal.aborted && !relayed) throw "Serveur trop lent : pas de réponse après 20 secondes.";
    // Le navigateur ne dit pas si c'est un blocage du serveur (CORS) ou le réseau.
    throw navigator.onLine ? WEB_BLOCKED : "Pas de connexion internet.";
  } finally { clearTimeout(timer); clearTimeout(totalTimer); }
}

/** @param relay adresse du relais, ou "" s'il n'est pas configuré. Il ne reçoit le lien que si la lecture directe est bloquée. */
export async function downloadIcs(url, { relay = "", onProgress = () => {} } = {}) {
  try { return await get(url, onProgress, false); }
  catch (err) { if (err !== WEB_BLOCKED || !relay) throw err; }
  const target = new URL(relay);
  target.searchParams.set("url", url);
  return get(target.href, onProgress, true);
}
