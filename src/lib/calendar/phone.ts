/** One-off "add to my phone calendar" helpers (pure). Times are ISO instants. */
export type PhoneEvent = { title: string; startsAt: string; endsAt: string; location: string | null };
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function googleCalendarUrl(e: PhoneEvent) {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title.slice(0, 200), dates: `${stamp(e.startsAt)}/${stamp(e.endsAt)}`, ctz: "America/Sao_Paulo", details: "Criado na MYRYRA · https://www.myryra.com" });
  if (e.location) q.set("location", e.location.slice(0, 200));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function icsFor(events: PhoneEvent[], nowIso: string) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYRYRA//Agenda MYRYRA//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  events.slice(0, 30).forEach((e, i) => {
    lines.push("BEGIN:VEVENT", `UID:${stamp(e.startsAt)}-${i}-${Math.abs(hash(e.title))}@myryra.com`, `DTSTAMP:${stamp(nowIso)}`,
      `DTSTART:${stamp(e.startsAt)}`, `DTEND:${stamp(e.endsAt)}`, `SUMMARY:${esc(e.title.slice(0, 200))}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location.slice(0, 200))}`);
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
function hash(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
