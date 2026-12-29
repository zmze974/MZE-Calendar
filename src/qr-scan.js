// Lecture de QR code, entièrement sur l'appareil. L'analyse du contenu et le décodage
// sont sans accès au DOM (testés avec `npm test`).
import jsQR from "./vendor/jsqr.js";

const MAX_URL = 2000;

/** Texte d'un QR code → lien d'agenda. Lève une erreur lisible si ce n'en est pas un. */
export function agendaFromQr(text) {
  const value = String(text ?? "").trim();
  if (/^(meridian|mzecal):/i.test(value)) throw new Error("Ce QR code contient des devoirs, pas un agenda. Pour les recevoir, colle leur code texte dans l'onglet Devoirs.");
  if (value.length > MAX_URL || !/^(https?|webcal):\/\/[^\s<>"]+$/i.test(value)) throw new Error("Ce QR code ne contient pas de lien d'agenda.");
  let url;
  try { url = new URL(value.replace(/^webcal:/i, "https:")); } catch { throw new Error("Ce QR code ne contient pas de lien d'agenda."); }
  if (url.username || url.password) throw new Error("Ce QR code ne contient pas de lien d'agenda.");
  return value;
}

/** Image RGBA → texte du QR code, ou null. */
export const readQr = ({ data, width, height }, { thorough = false } = {}) =>
  jsQR(data, width, height, { inversionAttempts: thorough ? "attemptBoth" : "dontInvert" })?.data || null;

function pixels(source, width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Fichier image → texte du QR code, ou null. */
export async function readQrFile(file) {
  const image = await createImageBitmap(file);
  try {
    // Une photo nette se lit mieux réduite, un petit QR code dans une grande capture non.
    for (const max of [1000, 2200, 500]) {
      const text = readQr(pixels(image, image.width, image.height, max), { thorough: true });
      if (text) return text;
    }
    return null;
  } finally { image.close(); }
}

const CAMERA_ERRORS = {
  NotAllowedError: "Accès à l'appareil photo refusé. Autorise-le dans les réglages de ton appareil, ou importe une image du QR code.",
  NotFoundError: "Aucun appareil photo trouvé. Importe une image du QR code.",
  NotReadableError: "L'appareil photo est déjà utilisé par une autre application.",
};

/**
 * Ouvre l'appareil photo et appelle `onText` à chaque QR code lu, jusqu'à ce qu'il renvoie `true`.
 * Aucune image n'est enregistrée. `signal` coupe l'appareil photo.
 */
export async function scanCamera(video, onText, signal) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("L'appareil photo n'est pas disponible ici. Importe une image du QR code.");
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1280 } } });
  } catch (err) { throw new Error(CAMERA_ERRORS[err.name] ?? "L'appareil photo ne démarre pas. Importe une image du QR code."); }
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  if (signal.aborted) return stop(); // fenêtre fermée pendant la demande d'autorisation
  signal.addEventListener("abort", stop, { once: true });
  video.srcObject = stream;
  await video.play().catch(() => {});
  const tick = () => {
    if (signal.aborted) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const text = readQr(pixels(video, video.videoWidth, video.videoHeight, 640));
      if (text && onText(text)) return;
    }
    timer = setTimeout(tick, 150);
  };
  tick();
}
