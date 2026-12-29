// Export iCalendar (RFC 5545), sans dépendance ni accès au DOM.
//
// Prévu pour une future synchronisation dans les deux sens : chaque élément garde
// un UID stable et une date de modification. Réimporter le fichier met donc à jour
// les événements au lieu de les dupliquer, dans les agendas qui respectent l'UID.

// Nom d'origine : le changer ferait apparaître en double les cours déjà importés ailleurs.
const DOMAIN = "mze-calendar";
const pad = (n) => String(n).padStart(2, "0");

const utc = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const dateOnly = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const escapeText = (s) => String(s ?? "").replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

/** Dernier jour inclus d'un cours « journée entière », dont la fin est le lendemain à minuit. */
export const lastDay = (start, end) => new Date(Math.max(+start, +new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)));

/** Lignes de 75 octets au plus, sans couper un caractère UTF-8. */
function fold(line) {
  const encoder = new TextEncoder();
  const out = [];
  let current = "", size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (size + n > 75) { out.push(current); current = " "; size = 1; }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join("\r\n");
}

/**
 * @param {Array<{id:string, title:string, description?:string, location?:string, url?:string,
 *   start:Date, end:Date, allDay?:boolean, updatedAt?:Date}>} events
 *   Pour `allDay`, `end` est le dernier jour inclus.
 */
export function buildIcs(events, now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Meridian//FR", "CALSCALE:GREGORIAN",
                 "METHOD:PUBLISH", "X-WR-CALNAME:Meridian"];
  for (const ev of events) {
    lines.push("BEGIN:VEVENT", `UID:${ev.id}@${DOMAIN}`, `DTSTAMP:${utc(now)}`);
    if (ev.updatedAt) lines.push(`LAST-MODIFIED:${utc(ev.updatedAt)}`);
    if (ev.allDay) {
      const after = new Date(ev.end);
      after.setDate(after.getDate() + 1); // DTEND est exclusif
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(ev.start)}`, `DTEND;VALUE=DATE:${dateOnly(after)}`);
    } else {
      lines.push(`DTSTART:${utc(ev.start)}`, `DTEND:${utc(ev.end)}`);
    }
    lines.push(`SUMMARY:${escapeText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeText(ev.location)}`);
    if (ev.url) lines.push(`URL:${ev.url}`);
    lines.push("TRANSP:TRANSPARENT", "END:VEVENT"); // n'occupe pas le créneau
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
