"use client";

import { T, useT } from "@/components/i18n";
import PushToggle from "@/components/push-toggle";
import { saveCloudEvent } from "@/lib/event-cloud";
import { scheduleEventReminder } from "@/lib/event-reminders";
import { LEAD_MINUTES, saveAgendaItem, type SaveDeps, type AgendaItem, type Lead } from "@/lib/mika-chat/agenda-items";
import { saveCloudPlan } from "@/lib/plan-cloud";
import Link from "next/link";
import { useRef, useState } from "react";

type Row = AgendaItem & { id: string; state: "" | "saved" | "no_reminder" | "error"; error?: string };
const DEPS: SaveDeps = {
  now: () => Date.now(),
  saveTask: (title, dueDate) => saveCloudPlan("Tarefas manuais", [{ id: crypto.randomUUID(), title, priority: "Normal", dueDate, completed: false }]),
  saveEvent: saveCloudEvent,
  remind: scheduleEventReminder,
};
const isSaved = (r: Row) => r.state === "saved" || r.state === "no_reminder";
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Everything the person asked for in one message: check, adjust, "Salvar tudo". Nothing is written before the tap. */
export default function AgendaCard({ items, onSaved }: { items: AgendaItem[]; onSaved: (text: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(() => items.map(i => ({ ...i, id: crypto.randomUUID(), state: "" })));
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  const pending = rows.filter(r => !isSaved(r));
  const change = (id: string, patch: Partial<Row>) => setRows(all => all.map(r => (r.id === id ? { ...r, ...patch } : r)));
  const leadLabel = (m: Lead) => m === 1440 ? t("1 dia antes") : m === 60 ? t("1 h antes") : t("{n} min antes", { n: m });

  async function save(r: Row): Promise<Row> {
    const result = await saveAgendaItem(r, DEPS);
    return result.state === "error" ? { ...r, ...result } : { ...r, state: result.state, remindMinutes: result.lead, error: undefined };
  }

  async function saveAll() {
    if (busy.current) return;
    busy.current = true; setWorking(true);
    const done: Row[] = [];
    for (const r of pending) {
      const result = await save(r);
      setRows(all => all.map(x => (x.id === r.id ? result : x)));
      if (isSaved(result)) done.push(result);
    }
    if (done.some(r => r.kind === "event")) window.dispatchEvent(new Event("myryra:events-updated"));
    if (done.some(r => r.kind === "task")) window.dispatchEvent(new Event("myryra:tasks-updated"));
    busy.current = false; setWorking(false);
    if (done.length) {
      const list = done.map(r => `${r.title}${r.time ? ` ${r.time}` : ""}`).join("; ");
      onSaved(t(done.length === pending.length ? "Salvei {n}: {list}." : "Salvei {n}: {list}. O restante não foi salvo: veja no cartão.", { n: done.length, list }));
    }
  }

  return (
    <div className="rounded-2xl border border-violet-400/40 bg-violet-500/[0.08] p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{"▦ Organiza"}</T></p>
      <ul className="mt-2 space-y-2">
        {rows.map(r => (
          <li key={r.id} className="rounded-xl border border-white/10 bg-slate-950/50 p-2">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 break-words font-semibold">{r.kind === "event" ? "📅" : "✅"} {r.title}</p>
              {isSaved(r) ? <span className="text-xs text-emerald-200"><T>{"Salvo ✓"}</T></span>
                : <button type="button" disabled={working} onClick={() => setRows(all => all.filter(x => x.id !== r.id))} aria-label={t("Tirar {title}", { title: r.title })} className="min-h-9 min-w-9 rounded-lg text-slate-300 hover:bg-white/10">✕</button>}
            </div>
            <p className="text-xs text-slate-300">{r.date ? br(r.date) : t("Sem data")}{r.kind === "task" ? ` · ${t("sem horário, sem lembrete")}` : ""}{r.location ? ` · ${r.location}` : ""}</p>
            {r.kind === "event" && (isSaved(r)
              ? <p className="text-xs text-slate-300">{r.time} · {r.state === "no_reminder" ? t("sem lembrete: ajuste na agenda") : r.remindMinutes === null ? t("Sem lembrete") : `🔔 ${leadLabel(r.remindMinutes)}`}</p>
              : <div className="mt-1 flex flex-wrap gap-2">
                  <input type="time" value={r.time ?? ""} disabled={working} onChange={e => change(r.id, { time: e.target.value, state: "", error: undefined })} aria-label={t("Horário de {title}", { title: r.title })} className="h-9 rounded-lg border border-white/15 bg-black/30 px-2 text-white" />
                  <select value={r.remindMinutes ?? ""} disabled={working} onChange={e => change(r.id, { remindMinutes: e.target.value ? Number(e.target.value) as Lead : null })} aria-label={t("Lembrete de {title}", { title: r.title })} className="h-9 rounded-lg border border-white/15 bg-slate-950 px-2 text-white">
                    <option value="">{t("Sem lembrete")}</option>
                    {LEAD_MINUTES.map(m => <option key={m} value={m}>🔔 {leadLabel(m)}</option>)}
                  </select>
                </div>)}
            {r.state === "error" && r.error && <p role="alert" className="mt-1 text-xs text-rose-200">{t(r.error)}</p>}
          </li>
        ))}
      </ul>
      {pending.length > 0 && <button type="button" disabled={working} onClick={() => void saveAll()} className="mt-2 h-10 w-full rounded-lg bg-violet-600 font-semibold disabled:opacity-50">{working ? t("Salvando...") : pending.length === 1 ? t("Salvar") : t("Salvar tudo ({n})", { n: pending.length })}</button>}
      {rows.some(isSaved) && <Link href="/dashboard" className="mt-2 block text-xs underline"><T>{"Ver no Organiza"}</T></Link>}
      {rows.some(r => r.kind === "event") && <div className="mt-2 space-y-1"><p className="text-xs text-slate-300"><T>{"Para os lembretes chegarem, os avisos precisam estar ligados neste aparelho:"}</T></p><PushToggle compact /></div>}
    </div>
  );
}
