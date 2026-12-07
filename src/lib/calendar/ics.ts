/** Minimal RFC 5545 builder for a read-only MYRYRA subscription feed. */
export type FeedEvent =
  | { uid: string; title: string; allDayDate: string; description?: string; location?: string }          // YYYY-MM-DD
  | { uid: string; title: string; startIso: string; minutes: number; description?: string; location?: string };

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}
function utcStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
/** Fold lines at 75 octets (approximated by characters) as required by RFC 5545. */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push((i ? " " : "") + line.slice(i, i + 73));
  return parts.join("\r\n");
}

export function buildIcs(events: FeedEvent[], nowIso: string): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYRYRA//Agenda MYRYRA//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:MYRYRA", "X-WR-TIMEZONE:America/Sao_Paulo", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  const stamp = utcStamp(nowIso);
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@myryra.com`, `DTSTAMP:${stamp}`);
    if ("allDayDate" in e) {
      const d = e.allDayDate.replace(/-/g, "");
      const next = new Date(e.allDayDate + "T12:00:00Z"); next.setUTCDate(next.getUTCDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`);
    } else {
      lines.push(`DTSTART:${utcStamp(e.startIso)}`, `DURATION:PT${Math.max(5, Math.min(20160, Math.round(e.minutes)))}M`);
    }
    lines.push(`SUMMARY:${escapeText(e.title.slice(0, 200))}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description.slice(0, 500))}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location.slice(0, 200))}`);
    lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Date (YYYY-MM-DD) of an instant in São Paulo. */
export function saoPauloDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
