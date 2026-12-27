// Rapports d'erreur anonymes. Sans accès au DOM (testé avec `npm test`).
// Un rapport contient le type d'erreur, l'endroit dans le code, la version et le
// système. Il est reconstruit champ par champ : rien d'autre ne peut partir.

export const MAX_REPORTS = 5; // par ouverture de l'application
const MAX_FRAMES = 12;

/** Retire d'un message tout ce qui pourrait venir des données : textes cités, liens, adresses, nombres longs. */
export function scrub(message) {
  return String(message ?? "").split("\n")[0]
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S*/gi, "[lien]")
    .replace(/\S*\.(ics|jsp|json)\S*/gi, "[fichier]")
    .replace(/\S+@\S+/g, "[adresse]")
    .replace(/"[^"]*"?|«[^»]*»?|“[^”]*”?|`[^`]*`?|(^|\s|\()'[^']*'?/g, "$1[texte]")
    .replace(/\d{4,}/g, "[nombre]")
    .slice(0, 160);
}

/** Pile d'appels : nom de fichier de l'application, ligne et fonction, sans chemin. */
export function parseStack(stack) {
  const frames = [];
  for (const line of String(stack ?? "").split("\n")) {
    const m = /^\s*(?:at\s+)?(?:(?:async\s+)?([\w$.<>]+)\s*[(@]|@)?.*?([\w-]+\.js)(?:\?[^:]*)?:(\d+):(\d+)\)?\s*$/.exec(line);
    if (m) frames.push({ function: (m[1] ?? "?").slice(0, 60), filename: m[2], lineno: +m[3], colno: +m[4], in_app: true });
    if (frames.length === MAX_FRAMES) break;
  }
  return frames.reverse(); // Sentry attend l'appel le plus récent en dernier
}

/** « Android 16 », « Windows », « iOS 19 »… : rien qui identifie l'appareil. */
export function systemName(userAgent) {
  const m = /Android (\d+)/.exec(userAgent);
  if (m) return `Android ${m[1]}`;
  const ios = /(?:iPhone|CPU) OS (\d+)_/.exec(userAgent);
  if (ios) return `iOS ${ios[1]}`;
  return /Windows/.test(userAgent) ? "Windows" : /Mac OS/.test(userAgent) ? "macOS" : /Linux/.test(userAgent) ? "Linux" : "Autre";
}

export function makeEvent(error, { version, system, edition }) {
  const name = String(error?.name ?? "Error");
  return {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    timestamp: Math.floor(Date.now() / 1000),
    platform: "javascript",
    level: "error",
    release: `mze-calendar@${version}`,
    tags: { system, edition },
    exception: { values: [{ type: /^\w{1,40}$/.test(name) ? name : "Error", value: scrub(error?.message), stacktrace: { frames: parseStack(error?.stack) } }] },
  };
}

const plain = (s) => String(s).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Dernier contrôle avant l'envoi : au moindre doute, le rapport entier est abandonné.
 * @param personal textes de l'utilisateur (noms d'agendas, matières, devoirs, motifs…)
 */
export function beforeSend(event, personal = []) {
  const text = plain(JSON.stringify(event));
  if (/:\/\/|\.ics|webcal|mzecal|\bade\b|@(?!\d)/.test(text.replace(/mze-calendar@/, ""))) return null;
  const message = plain(event.exception.values[0].value);
  for (const p of personal) {
    const word = plain(p ?? "").trim();
    if (word.length >= 3 && message.includes(word)) return null;
  }
  return event;
}

/** « https://cle@hote/42 » → adresse d'envoi, ou null si la valeur est absente ou invalide. */
export function parseDsn(dsn) {
  const m = /^https:\/\/([0-9a-f]{16,64})@([a-z0-9.-]+)\/(\d+)$/i.exec(dsn ?? "");
  return m && { url: `https://${m[2]}/api/${m[3]}/envelope/?sentry_key=${m[1]}&sentry_version=7` };
}

/** Format d'envoi de Sentry. `infer_ip` : demande de ne pas enregistrer l'adresse IP. */
export function envelope(event) {
  const body = JSON.stringify({ ...event, sdk: { name: "mze.calendar", version: "1", settings: { infer_ip: "never" } } });
  return `${JSON.stringify({ event_id: event.event_id })}\n{"type":"event"}\n${body}\n`;
}

/** Texte du bouton « Copier le rapport de diagnostic ». */
export function reportText({ version, edition, system, screen, language, timeZone, settings, counts, sync, errors }) {
  const yes = (v) => (v ? "oui" : "non");
  return [
    `MZE Calendar ${version} (${edition}, ${system})`,
    `Écran : ${screen} · Langue : ${language} · Fuseau : ${timeZone}`,
    `Agendas : ${counts.calendars} · Cours : ${counts.courses} · Devoirs : ${counts.homework} · Absences : ${counts.absences}`,
    `Réglages : horaires corrigés ${yes(settings.fixTimes)}, fuseau ${settings.timezone}, bas débit ${yes(settings.lowData)}, thème ${settings.theme}`,
    `Synchronisation : ${sync}`,
    errors.length ? "Dernières erreurs :" : "Aucune erreur depuis l'ouverture.",
    ...errors.map((e) => {
      const { type, value, stacktrace } = e.exception.values[0];
      const at = stacktrace.frames.at(-1);
      return `- ${type} : ${value}${at ? ` (${at.filename}:${at.lineno})` : ""}`;
    }),
  ].join("\n");
}
