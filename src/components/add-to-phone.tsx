"use client";

import { googleCalendarUrl, icsFor, type PhoneEvent } from "@/lib/calendar/phone";

/** After saving in the MYRYRA agenda: also put it in the phone's own calendar (Google or iPhone/Outlook). */
export default function AddToPhone({ events }: { events: PhoneEvent[] }) {
  if (!events.length) return null;
  function downloadIcs() {
    const blob = new Blob([icsFor(events, new Date().toISOString())], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "myryra.ics"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  const btn = "inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-white/15 px-3 text-xs font-semibold hover:bg-white/10";
  return (
    <div className="mt-2 space-y-1">
      <p className="text-[11px] text-slate-400">Também no calendário do celular:</p>
      <div className="flex flex-wrap gap-2">
        {events.length === 1 && <a href={googleCalendarUrl(events[0])} target="_blank" rel="noopener noreferrer" className={btn}>📆 Google Agenda</a>}
        <button type="button" onClick={downloadIcs} className={btn}>🍎 iPhone / Outlook{events.length > 1 ? ` (${events.length})` : ""}</button>
      </div>
    </div>
  );
}
