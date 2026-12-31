/** Calendar links for the closed date (2 hours by default), for any phone and without an account. */
export function calendarLinks(e: { title: string; place: string | null; at: string; uid: string }) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = Date.parse(e.at), end = start + 2 * 3_600_000;
  const esc = (s: string) => s.replace(/[\\,;]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYRYRA//Ta combinado//PT", "BEGIN:VEVENT", `UID:${e.uid}@myryra.com`, `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), "BEGIN:VALARM", "TRIGGER:-PT3H", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(start)}/${stamp(end)}`, ...(e.place ? { location: e.place } : {}) });
  return { google: `https://calendar.google.com/calendar/render?${q}`, ics: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` };
}
