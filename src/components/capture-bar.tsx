"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CAPTURE_QUEUE_KEY, classifyCapture, type Capture, type CaptureKind } from "@/lib/capture/classify";
import { saveCloudPlan } from "@/lib/plan-cloud";
import { saveCloudEvent } from "@/lib/event-cloud";
import { createClient } from "@/lib/supabase/client";
import { useLocale, useT } from "@/components/i18n";

type Queued = { text: string; kind: CaptureKind | "auto"; at: number };

const KINDS: { kind: CaptureKind; icon: string; label: string }[] = [
  { kind: "task", icon: "✅", label: "Tarefa" },
  { kind: "event", icon: "📅", label: "Compromisso" },
  { kind: "idea", icon: "💡", label: "Ideia" },
  { kind: "journey", icon: "🚀", label: "Sonho" },
  { kind: "lesson", icon: "✎", label: "Aprender" },
  { kind: "concierge", icon: "✦", label: "Resolver" },
  { kind: "routine", icon: "🔁", label: "Rotina" },
];
const SAVED_HERE: CaptureKind[] = ["task", "event", "idea"];

function readQueue(): Queued[] {
  try { const v = JSON.parse(localStorage.getItem(CAPTURE_QUEUE_KEY) ?? "[]"); return Array.isArray(v) ? v.filter(q => q && typeof q.text === "string") : []; } catch { return []; }
}
function writeQueue(q: Queued[]) {
  try { if (q.length) localStorage.setItem(CAPTURE_QUEUE_KEY, JSON.stringify(q.slice(-50))); else localStorage.removeItem(CAPTURE_QUEUE_KEY); } catch { /* storage unavailable */ }
}

/** Saves a capture that lives in MYRYRA itself (task, event, idea). Throws on failure. */
async function persist(c: Capture) {
  if (c.kind === "task") {
    await saveCloudPlan("Tarefas manuais", [{ id: crypto.randomUUID(), title: c.title, priority: c.priority, dueDate: c.dueDate, completed: false }]);
    window.dispatchEvent(new Event("myryra:tasks-updated"));
  } else if (c.kind === "event" && c.startsAt) {
    const start = new Date(c.startsAt);
    await saveCloudEvent({ title: c.title, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString() });
  } else if (c.kind === "idea") {
    const { error } = await createClient().from("myryra_ideas").insert({ body: c.title.slice(0, 2000) });
    if (error) throw new Error("Não foi possível salvar a ideia.");
  }
}

const offline = (e: unknown) => typeof navigator !== "undefined" && (!navigator.onLine || e instanceof TypeError);

/**
 * "Anote e pronto": one field, MIKA guesses what it is while you type, Enter saves.
 * Without internet the note waits on this device and syncs by itself when the connection returns.
 */
export default function CaptureBar() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [override, setOverride] = useState<CaptureKind | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string; href?: string } | null>(null);
  const [pending, setPending] = useState(0);

  const guess = useMemo(() => (text.trim() ? classifyCapture(text) : null), [text]);
  const kind = override ?? guess?.kind ?? "task";
  const meta = KINDS.find(k => k.kind === kind) ?? KINDS[0];

  // Flush notes saved while offline (here or on the offline page), now and whenever the connection returns.
  useEffect(() => {
    let alive = true;
    const flush = async () => {
      await Promise.resolve();
      const queue = readQueue();
      if (!queue.length || !navigator.onLine) { if (alive) setPending(queue.length); return; }
      const left: Queued[] = [];
      for (const q of queue) {
        const guessed = classifyCapture(q.text);
        const c: Capture = { ...guessed, kind: q.kind === "auto" ? guessed.kind : q.kind };
        // Offline notes always land somewhere: dreams and lessons become ideas, the rest become tasks.
        if (c.kind === "journey" || c.kind === "lesson") c.kind = "idea";
        else if (!SAVED_HERE.includes(c.kind)) c.kind = "task";
        if (c.kind === "event" && !c.startsAt) c.kind = "task";
        try { await persist(c); } catch { left.push(q); }
      }
      writeQueue(left);
      if (!alive) return;
      setPending(left.length);
      if (left.length < queue.length) setNote({ ok: true, text: t("Sincronizei {n} anotação(ões) feitas sem internet ✓", { n: queue.length - left.length }) });
    };
    void flush();
    window.addEventListener("online", flush);
    if (new URLSearchParams(window.location.search).get("anotar") === "1") input.current?.focus();
    return () => { alive = false; window.removeEventListener("online", flush); };
  }, [t]);

  async function submit() {
    const raw = text.trim();
    if (!raw || busy) return;
    const c: Capture = { ...classifyCapture(raw), kind };
    if (c.kind === "event" && !c.startsAt) c.kind = "task";
    setNote(null);

    if (!SAVED_HERE.includes(c.kind)) {
      setText(""); setOverride(null); setChoosing(false);
      if (c.kind === "journey") router.push(`/journey?goal=${encodeURIComponent(c.title)}#journey-create`);
      else if (c.kind === "lesson") router.push(`/mika-professora?topic=${encodeURIComponent(c.title)}`);
      else window.dispatchEvent(new CustomEvent("myryra:open-mika", { detail: raw }));
      return;
    }

    setBusy(true);
    try {
      if (!navigator.onLine) throw new TypeError("offline");
      await persist(c);
      const when = c.kind === "event" && c.startsAt
        ? new Date(c.startsAt).toLocaleString(locale === "en" ? "en-US" : "pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
        : c.dueDate ? new Date(`${c.dueDate}T12:00:00`).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }) : "";
      const label = c.kind === "task" ? t("Tarefa salva") : c.kind === "event" ? t("Compromisso na agenda") : t("Ideia guardada");
      setNote({ ok: true, text: `${meta.icon} ${label}${when ? ` · ${when}` : ""} ✓`, href: c.kind === "idea" ? "/ideias" : c.kind === "event" ? "/dashboard#vyra-calendar" : "/dashboard#vyra-tasks" });
      setText(""); setOverride(null); setChoosing(false);
    } catch (e) {
      if (offline(e)) {
        const queue = [...readQueue(), { text: raw, kind: c.kind, at: Date.now() }];
        writeQueue(queue); setPending(queue.length);
        setNote({ ok: true, text: t("Sem internet: guardei no aparelho e salvo sozinha quando a conexão voltar.") });
        setText(""); setOverride(null); setChoosing(false);
      } else {
        setNote({ ok: false, text: e instanceof Error ? t(e.message) : t("Não foi possível salvar.") });
      }
    } finally { setBusy(false); }
  }

  const preview = guess && (kind === "task" || kind === "event") && (guess.dueDate || guess.startsAt)
    ? (guess.startsAt ? guess.startsAt.slice(8, 10) + "/" + guess.startsAt.slice(5, 7) + " " + guess.startsAt.slice(11) : guess.dueDate!.slice(8, 10) + "/" + guess.dueDate!.slice(5, 7))
    : "";

  return (
    <section aria-label={t("Anotar rápido")} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
      <form onSubmit={e => { e.preventDefault(); void submit(); }} className="flex items-center gap-2">
        <input ref={input} value={text} onChange={e => { setText(e.target.value); setOverride(null); }} maxLength={300} enterKeyHint="done" autoComplete="off"
          aria-label={t("O que você quer lembrar ou fazer?")} placeholder={t("O que você quer lembrar ou fazer?")}
          className="h-12 min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/70 px-4 text-base text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none" />
        <button type="submit" disabled={!text.trim() || busy} className="h-12 shrink-0 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-40">{busy ? "…" : t("Anotar")}</button>
      </form>
      {text.trim() && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <button type="button" onClick={() => setChoosing(v => !v)} aria-expanded={choosing} className="rounded-full border border-violet-400/40 bg-violet-600/15 px-3 py-1 text-violet-100">
            {meta.icon} {t(meta.label)}{preview && ` · ${preview}`} <span aria-hidden="true">▾</span>
          </button>
          {!choosing && <span className="text-slate-400">{SAVED_HERE.includes(kind) ? t("Enter salva. Toque para mudar o tipo.") : t("Enter abre o lugar certo para isso.")}</span>}
          {choosing && KINDS.filter(k => k.kind !== kind).map(k => (
            <button key={k.kind} type="button" onClick={() => { setOverride(k.kind); setChoosing(false); input.current?.focus(); }} className="rounded-full border border-white/10 px-3 py-1 text-slate-200 hover:bg-white/10">{k.icon} {t(k.label)}</button>
          ))}
        </div>
      )}
      {note && <p role="status" className={`mt-2 text-sm ${note.ok ? "text-emerald-200" : "text-rose-200"}`}>{note.text}{note.href && <> · <a href={note.href} className="underline">{t("Ver")}</a></>}</p>}
      {pending > 0 && !note && <p className="mt-2 text-xs text-amber-200">{t("{n} anotação(ões) esperando a internet para salvar.", { n: pending })}</p>}
    </section>
  );
}
