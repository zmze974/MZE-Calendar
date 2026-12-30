// Relais CORS de la version web de Meridian (Cloudflare Worker) : GET /?url=https://…
// Ne garde rien et n'écrit aucun journal : ne jamais ajouter de console.log ici, les liens sont personnels.

import { checkUrl, isAllowedOrigin } from "./check-url.js";

const TIMEOUT_MS = 15_000; // jusqu'au début de la réponse
const TOTAL_TIMEOUT_MS = 60_000;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const HEAD_BYTES = 1024; // le fichier doit commencer par BEGIN:VCALENDAR : le relais ne sert à rien d'autre

/** Suit les redirections une par une : chaque adresse est vérifiée comme la première. */
async function fetchCalendar(url, signal) {
  for (let hops = 0; ; hops++) {
    const response = await fetch(url.href, { signal, redirect: "manual", cache: "no-store",
      headers: { Accept: "text/calendar, */*;q=0.5", "User-Agent": "Meridian-Relay" } });
    const location = [301, 302, 303, 307, 308].includes(response.status) && response.headers.get("location");
    if (!location) return response;
    await response.body?.cancel();
    let next = null;
    try { next = checkUrl(new URL(location, url).href); } catch {}
    if (!next || hops >= MAX_REDIRECTS || (url.protocol === "https:" && next.protocol !== "https:")) return null;
    url = next;
  }
}

/** Lit le début du fichier. Retourne les morceaux lus, ou null si ce n'est pas un calendrier. */
async function readHead(reader) {
  const chunks = [];
  let size = 0, text = "";
  const decoder = new TextDecoder("latin1");
  while (size < HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    text += decoder.decode(value.subarray(0, HEAD_BYTES));
    if (text.includes("BEGIN:VCALENDAR")) return chunks;
  }
  return null;
}

async function relay(request) {
  const origin = request.headers.get("origin");
  if (!isAllowedOrigin(origin)) return new Response(null, { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Expose-Headers": "X-Upstream-Status", Vary: "Origin",
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const refuse = (status, more = {}) => new Response(null, { status, headers: { ...headers, ...more } });
  if (request.method === "OPTIONS") return refuse(204, { "Access-Control-Allow-Methods": "GET" });
  if (request.method !== "GET") return refuse(405);

  const self = new URL(request.url);
  const url = checkUrl(self.searchParams.get("url"));
  if (!url || url.hostname === self.hostname) return refuse(400);

  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let streaming = false;
  try {
    const response = await fetchCalendar(url, abort.signal);
    if (!response) return refuse(400);
    // 520 à 530 : Cloudflare n'a pas pu joindre le serveur (certificat incomplet par exemple).
    if (response.status >= 520 && response.status <= 530) return refuse(502);
    if (response.status !== 200) return refuse(502, { "X-Upstream-Status": String(response.status) });
    if (Number(response.headers.get("content-length")) > MAX_BYTES) return refuse(413);
    if (!response.body) return refuse(422);

    const reader = response.body.getReader();
    const head = await readHead(reader);
    if (!head) return refuse(422);
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(), TOTAL_TIMEOUT_MS);
    let sent = 0;
    const body = new ReadableStream({
      async pull(controller) {
        try {
          const { done, value } = head.length ? { value: head.shift() } : await reader.read();
          if (done) { clearTimeout(timer); controller.close(); return; }
          sent += value.length;
          if (sent > MAX_BYTES) throw new Error("trop volumineux");
          controller.enqueue(value);
        } catch (err) { clearTimeout(timer); abort.abort(); controller.error(err); } // jamais un fichier coupé présenté comme complet
      },
      cancel() { clearTimeout(timer); abort.abort(); },
    });
    streaming = true;
    return new Response(body, { headers: { ...headers, "Content-Type": "text/calendar" } });
  } catch {
    return refuse(abort.signal.aborted ? 504 : 502);
  } finally {
    if (!streaming) { clearTimeout(timer); abort.abort(); }
  }
}

export default { fetch: relay };
