"use client";

import { T, useLocale, useT } from "@/components/i18n";
import { hasNativePush, isNativeAndroidShell } from "@/lib/android-app";
import PushToggle from "@/components/push-toggle";
import type { Reminder } from "@/lib/mika-chat/reminder";
import { localInput } from "@/lib/steps/times";
import { useEffect, useRef, useState } from "react";

/** One reminder asked in the chat. Nothing is saved before the tap (or a typed "sim", which raises `confirm`). */
export default function ReminderCard({ reminder, confirm, onSaved }: { reminder: Reminder; confirm: number; onSaved: (text: string) => void }) {
  const t = useT();
  const locale = useLocale() === "en" ? "en-US" : "pt-BR";
  const [title, setTitle] = useState(reminder.title);
  const [when, setWhen] = useState(() => localInput(new Date(reminder.at)));
  const [email, setEmail] = useState(reminder.email);
  const [state, setState] = useState<"" | "working" | "done">("");
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function save() {
    if (busy.current || state === "done") return;
    const at = new Date(when);
    if (title.trim().length < 2) { setError(t("Escreva o que você quer lembrar (de 2 a 120 letras).")); return; }
    if (Number.isNaN(at.getTime())) { setError(t("Escolha um horário que ainda não passou.")); return; }
    busy.current = true; setState("working"); setError("");
    const r = await fetch("/api/steps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), at: at.toISOString(), email }) }).catch(() => null);
    const j = await r?.json().catch(() => null) as { error?: string } | null;
    busy.current = false;
    if (!r?.ok) { setState(""); setError(t(j?.error ?? "Não foi possível salvar agora.")); return; }
    setState("done");
    window.dispatchEvent(new Event("myryra:events-updated"));
    onSaved(t("Marcado para {when}: {title}.", { when: at.toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), title: title.trim() }));
  }
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => { if (confirm > 0) void latest.current(); }, [confirm]);

  const field = "h-11 w-full rounded-lg border border-white/15 bg-black/30 px-3 text-base text-white [color-scheme:dark] disabled:opacity-70";
  const locked = state !== "";
  return (
    <div className="space-y-2 rounded-2xl border border-violet-400/40 bg-violet-500/[0.08] p-3 text-sm">
      <p className="font-semibold">🔔 <T>{"Lembrete"}</T></p>
      <input value={title} maxLength={120} disabled={locked} onChange={e => setTitle(e.target.value)} aria-label={t("O que lembrar")} className={field} />
      <input type="datetime-local" value={when} disabled={locked} onChange={e => setWhen(e.target.value)} aria-label={t("Dia e hora")} className={field} />
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={email} disabled={locked} onChange={e => setEmail(e.target.checked)} className="h-5 w-5 accent-violet-600" /><T>{"Avisar no e-mail da minha conta"}</T></label>
      {state === "done" ? <p className="font-semibold text-emerald-200"><T>{"Lembrete marcado ✓"}</T></p>
        : <button type="button" disabled={locked} onClick={() => void save()} className="h-11 w-full rounded-lg bg-violet-600 font-semibold disabled:opacity-50">{t(state === "working" ? "Salvando..." : "Marcar lembrete")}</button>}
      {error && <p role="alert" className="text-xs text-rose-200">{error}</p>}
      {isNativeAndroidShell() && !hasNativePush()
        ? <p className="text-xs text-slate-300"><T>{"Chega no seu e-mail e no Telegram da MIKA, se estiver conectado. Pode demorar até 5 minutos depois da hora."}</T></p>
        : <><p className="text-xs text-slate-300"><T>{"Pode chegar até 5 minutos depois da hora. Para receber também neste celular, ligue os avisos:"}</T></p><PushToggle compact /></>}
    </div>
  );
}
