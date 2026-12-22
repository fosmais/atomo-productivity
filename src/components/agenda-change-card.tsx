"use client";

import { T, useT } from "@/components/i18n";
import { dateSP, timeSP, type AgendaChange } from "@/lib/mika-chat/agenda-changes";
import Link from "next/link";
import { useRef, useState } from "react";

type Row = AgendaChange & { done?: "moved" | "none" | "failed" | "kept"; error?: string };
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Changes MIKA understood ("muda a manicure para 13h"). Before → after, and nothing is written before the tap. */
export default function AgendaChangeCard({ changes, onDone }: { changes: AgendaChange[]; onDone: (text: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(changes);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  const pending = rows.filter(r => !r.done);
  const patch = (id: string, p: Partial<Row>) => setRows(all => all.map(r => (r.id === id ? { ...r, ...p } : r)));
  const said = (r: Row) => r.action === "cancel" ? t("{title} foi cancelado", { title: r.title })
    : r.action === "rename" ? t("{title} agora se chama {name}", { title: r.title, name: r.newTitle ?? "" })
    : t("{title} foi para {date} às {time}", { title: r.title, date: br(r.date), time: r.time });

  async function confirm() {
    if (busy.current) return;
    busy.current = true; setWorking(true);
    const done: string[] = [];
    for (const r of pending) {
      patch(r.id, { error: undefined });
      try {
        const res = await fetch("/api/mika/agenda-change", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ id: r.id, action: r.action, startsAt: r.startsAt, date: r.date, time: r.time, newTitle: r.newTitle }) });
        const j = await res.json().catch(() => ({})) as { error?: string; reminder?: Row["done"] };
        if (!res.ok) { patch(r.id, { error: j.error || "Não foi possível mudar o compromisso agora." }); continue; }
        patch(r.id, { done: j.reminder ?? "none" }); done.push(said(r));
      } catch { patch(r.id, { error: "Sem conexão. Confira a agenda antes de tentar de novo." }); }
    }
    busy.current = false; setWorking(false);
    if (done.length) { window.dispatchEvent(new Event("myryra:events-updated")); onDone(`${t("Pronto")}: ${done.join("; ")}.`); }
  }

  const field = "[color-scheme:dark] h-9 rounded-lg border border-white/15 bg-black/30 px-2 text-white";
  return (
    <div className="rounded-2xl border border-violet-400/40 bg-violet-500/[0.08] p-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{"▦ Organiza"}</T></p>
      <ul className="mt-2 space-y-2">
        {rows.map(r => (
          <li key={r.id} className="rounded-xl border border-white/10 bg-slate-950/50 p-2">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 break-words font-semibold">{r.action === "cancel" ? "🗑️" : r.action === "rename" ? "✏️" : "📅"} {r.title}</p>
              {r.done ? <span className="text-xs text-emerald-200"><T>{"Feito ✓"}</T></span>
                : <button type="button" disabled={working} onClick={() => setRows(all => all.filter(x => x.id !== r.id))} aria-label={t("Não mudar {title}", { title: r.title })} className="min-h-9 min-w-9 rounded-lg text-slate-300 hover:bg-white/10">✕</button>}
            </div>
            <p className="text-xs text-slate-300">{t(r.done ? "Antes: {date} às {time}" : "Marcado para {date} às {time}", { date: br(dateSP(r.startsAt)), time: timeSP(r.startsAt) })}</p>
            {r.action === "cancel" && !r.done && <p className="mt-1 text-xs text-rose-200"><T>{"Vai sair da agenda, com os lembretes."}</T></p>}
            {r.action === "rename" && <p className="mt-1 text-xs">→ {r.newTitle}</p>}
            {r.action === "move" && (r.done ? <p className="mt-1 text-xs">→ {br(r.date)} {r.time}</p> : <div className="mt-1 flex flex-wrap items-center gap-2"><span aria-hidden>→</span>
              <input type="date" value={r.date} disabled={working} onChange={e => patch(r.id, { date: e.target.value, error: undefined })} aria-label={t("Novo dia de {title}", { title: r.title })} className={field} />
              <input type="time" value={r.time} disabled={working} onChange={e => patch(r.id, { time: e.target.value, error: undefined })} aria-label={t("Novo horário de {title}", { title: r.title })} className={field} /></div>)}
            {r.done === "moved" && <p className="mt-1 text-xs text-slate-300"><T>{"🔔 O lembrete mudou junto."}</T></p>}
            {r.done === "failed" && <p role="alert" className="mt-1 text-xs text-amber-200"><T>{"O compromisso mudou, mas o lembrete não. Confira na agenda."}</T></p>}
            {r.error && <p role="alert" className="mt-1 text-xs text-rose-200">{t(r.error)}</p>}
          </li>
        ))}
      </ul>
      {pending.length > 0 && <button type="button" disabled={working} onClick={() => void confirm()} className="mt-2 h-10 w-full rounded-lg bg-violet-600 font-semibold disabled:opacity-50">{working ? t("Mudando...") : pending.length > 1 ? t("Confirmar {n} mudanças", { n: pending.length }) : pending[0].action === "cancel" ? t("Confirmar cancelamento") : t("Confirmar mudança")}</button>}
      {rows.some(r => r.done) && <Link href="/dashboard" className="mt-2 block text-xs underline"><T>{"Ver no Organiza"}</T></Link>}
    </div>
  );
}
