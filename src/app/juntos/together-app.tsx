"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { T, useT } from "@/components/i18n";
import { CELEBRATION, inviteText, nextSunday, todaySP } from "@/lib/together/rules";

// "Primeiro passo juntos": wish → goal + first step that fits this week → who will be at your side →
// what to share → WhatsApp invitation. The other person answers on the link, without an account.
type Reply = { id: number; kind: "accept" | "message" | "meet"; name: string | null; body: string | null; meetAt: string | null; at: string };
type Step = { id: string; supporter: string; goal: string; step: string; dueOn: string; status: "open" | "done"; acceptedAt: string | null; doneAt: string | null; expired: boolean; link: string; whatsapp: string; replies: Reply[] };

const field = "w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-slate-400 focus:border-fuchsia-300 focus:outline-none";
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  if (r.status === 401) { window.location.assign("/login?next=%2Fjuntos"); throw new Error("login"); }
  if (!r.ok) throw new Error(data?.error ?? "Não foi possível agora. Tente de novo em instantes.");
  return data;
}

export default function TogetherApp({ firstName }: { firstName: string }) {
  const t = useT();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [celebrate, setCelebrate] = useState<Step | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const d = await call("/api/together", "GET") as { steps: Step[] }; setSteps(d.steps); } catch (e) { if ((e as Error).message !== "login") setSteps([]); }
  }, []);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) void load(); }); return () => { alive = false; }; }, [load]);

  if (!steps) return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400"><T>{"Carregando..."}</T></p>;
  const open = steps.filter(s => s.status === "open" && !s.expired);

  return (
    <div className="space-y-4">
      {celebrate && <Celebration step={celebrate} onClose={() => setCelebrate(null)} />}
      {msg && <p role="status" className="rounded-xl border border-fuchsia-300/30 bg-fuchsia-500/10 p-3 text-sm">{t(msg)}</p>}
      {(creating || !steps.length) ? <NewStep firstName={firstName} onDone={() => { setCreating(false); void load(); }} onCancel={steps.length ? () => setCreating(false) : undefined} />
        : <button type="button" onClick={() => setCreating(true)} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 font-semibold">＋ <T>{"Novo primeiro passo"}</T></button>}
      {steps.length > 0 && (
        <section aria-labelledby="juntos-lista" className="space-y-3">
          <h2 id="juntos-lista" className="text-lg font-bold"><T>{"Seus passos"}</T></h2>
          {steps.map(s => <StepCard key={s.id} step={s} onChanged={load} onCelebrate={() => setCelebrate(s)} setMsg={setMsg} />)}
          {!open.length && <p className="text-xs text-slate-400"><T>{"Nenhum passo em andamento agora."}</T></p>}
        </section>
      )}
    </div>
  );
}

function NewStep({ firstName, onDone, onCancel }: { firstName: string; onDone: () => void; onCancel?: () => void }) {
  const t = useT();
  const [wish, setWish] = useState("");
  const [goal, setGoal] = useState("");
  const [step, setStep] = useState("");
  const [cheer, setCheer] = useState("");
  const [due, setDue] = useState(() => nextSunday());
  const [supporter, setSupporter] = useState("");
  const [me, setMe] = useState(firstName);
  const [shareGoal, setShareGoal] = useState(true);
  const [shareDate, setShareDate] = useState(true);
  const [custom, setCustom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safety, setSafety] = useState<string | null>(null);
  const [made, setMade] = useState<{ link: string; whatsapp: string } | null>(null);
  const preview = useMemo(() => (goal && step ? inviteText({ goal, step, dueOn: due, shareGoal, shareDate }) : ""), [goal, step, due, shareGoal, shareDate]);
  const message = custom ?? preview;

  async function suggest() {
    setBusy(true); setError(null); setSafety(null);
    try {
      const d = await call("/api/together/suggest", "POST", { wish }) as { goal?: string; step?: string; encouragement?: string; safety?: boolean; reply?: string };
      if (d.safety) { setSafety(d.reply ?? ""); return; }
      setGoal(d.goal ?? ""); setStep(d.step ?? ""); setCheer(d.encouragement ?? ""); setCustom(null);
    } catch (e) { if ((e as Error).message !== "login") setError((e as Error).message); } finally { setBusy(false); }
  }
  async function create() {
    setBusy(true); setError(null);
    try { setMade(await call("/api/together", "POST", { fromName: me, supporterName: supporter, wish, goal, step, dueOn: due, shareGoal, shareDate, message }) as { link: string; whatsapp: string }); }
    catch (e) { if ((e as Error).message !== "login") setError((e as Error).message); } finally { setBusy(false); }
  }

  if (made) return (
    <section className="rounded-2xl border border-emerald-300/40 bg-emerald-500/[0.08] p-4 text-center">
      <p className="text-3xl" aria-hidden="true">💜</p>
      <h2 className="mt-1 text-lg font-bold">{t("Agora é só mandar para {name}", { name: supporter })}</h2>
      <p className="mt-1 text-sm text-slate-300"><T>{"A pessoa responde pelo link, sem precisar criar conta. Você recebe um aviso quando chegar a resposta."}</T></p>
      <a href={made.whatsapp} target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 font-bold text-emerald-950">{t("Enviar para {name} pelo WhatsApp", { name: supporter })}</a>
      <button type="button" onClick={() => void navigator.clipboard?.writeText(`${message}\n${made.link}`).catch(() => undefined)} className="mt-2 w-full text-sm text-emerald-100 underline"><T>{"Copiar convite"}</T></button>
      <button type="button" onClick={onDone} className="mt-3 w-full text-sm text-slate-300 underline"><T>{"Ver meus passos"}</T></button>
    </section>
  );

  return (
    <section aria-labelledby="juntos-novo" className="space-y-4 rounded-2xl border border-fuchsia-300/30 bg-[#17112e] p-4">
      <div>
        <h2 id="juntos-novo" className="text-lg font-bold"><T>{"O que você vive adiando?"}</T></h2>
        <p className="mt-1 text-xs text-slate-300"><T>{"Fica só entre você e a MIKA. Ninguém mais vê este texto."}</T></p>
        <textarea value={wish} maxLength={300} rows={3} onChange={e => setWish(e.target.value)} placeholder={t("Ex.: Quero voltar a estudar, mas tenho vergonha de começar aos 40.")} className={field + " mt-2 py-2"} />
        <button type="button" disabled={busy || wish.trim().length < 3} onClick={() => void suggest()} className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl bg-fuchsia-500 text-sm font-semibold disabled:opacity-50">✦ <T>{busy && !goal ? "A MIKA está pensando..." : goal ? "Pedir outra ideia à MIKA" : "A MIKA monta o primeiro passo"}</T></button>
      </div>
      {safety && <p role="alert" className="whitespace-pre-line rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-sm text-amber-50">{safety}</p>}

      {goal && step && (<>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          {cheer && <p className="text-sm text-fuchsia-100">🐱 {cheer}</p>}
          <label className="mt-2 block text-xs text-slate-300"><T>{"Seu objetivo"}</T><input value={goal} maxLength={80} onChange={e => { setGoal(e.target.value); setCustom(null); }} className={field + " mt-1 min-h-11"} /></label>
          <label className="mt-2 block text-xs text-slate-300"><T>{"Primeiro passo (cabe nesta semana)"}</T><input value={step} maxLength={160} onChange={e => { setStep(e.target.value); setCustom(null); }} className={field + " mt-1 min-h-11"} /></label>
          <label className="mt-2 block text-xs text-slate-300"><T>{"Até quando"}</T><input type="date" value={due} min={todaySP()} onChange={e => { setDue(e.target.value); setCustom(null); }} className={field + " mt-1 min-h-11"} /></label>
        </div>
        <div>
          <h3 className="text-base font-bold">🐱 <T>{"Quem você gostaria de ter ao seu lado nessa conquista?"}</T></h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-300"><T>{"Nome da pessoa"}</T><input value={supporter} maxLength={40} onChange={e => setSupporter(e.target.value)} placeholder={t("Ex.: Ana")} className={field + " mt-1 min-h-11"} /></label>
            <label className="text-xs text-slate-300"><T>{"Seu nome no convite"}</T><input value={me} maxLength={40} onChange={e => setMe(e.target.value)} className={field + " mt-1 min-h-11"} /></label>
          </div>
        </div>
        <fieldset className="min-w-0 rounded-xl border border-white/10 p-3">
          <legend className="px-1 text-sm font-semibold"><T>{"O que compartilhar"}</T></legend>
          <p className="text-xs text-slate-400"><T>{"O primeiro passo sempre vai. O que você escreveu no começo nunca vai."}</T></p>
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={shareGoal} onChange={e => { setShareGoal(e.target.checked); setCustom(null); }} /> <T>{"Mostrar meu objetivo"}</T></label>
          <label className="mt-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={shareDate} onChange={e => { setShareDate(e.target.checked); setCustom(null); }} /> <T>{"Mostrar a data"}</T></label>
          <label className="mt-3 block text-xs text-slate-300"><T>{"Mensagem do convite (você pode editar)"}</T>
            <textarea value={message} maxLength={500} rows={5} onChange={e => setCustom(e.target.value)} className={field + " mt-1 py-2"} /></label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-rose-200">{t(error)}</p>}
        <button type="button" disabled={busy || !supporter.trim() || !me.trim() || !message.trim()} onClick={() => void create()} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 font-bold disabled:opacity-50"><T>{busy ? "Criando..." : "Criar convite"}</T></button>
      </>)}
      {error && !goal && <p role="alert" className="text-sm text-rose-200">{t(error)}</p>}
      {onCancel && <button type="button" onClick={onCancel} className="w-full text-sm text-slate-300 underline"><T>{"Cancelar"}</T></button>}
    </section>
  );
}

function StepCard({ step: s, onChanged, onCelebrate, setMsg }: { step: Step; onChanged: () => Promise<void>; onCelebrate: () => void; setMsg: (m: string | null) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const act = async (action: "done" | "cancel" | "hide", replyId?: number) => {
    setBusy(true); setMsg(null);
    try { await call(`/api/together/${s.id}`, "POST", { action, replyId }); if (action === "done") onCelebrate(); await onChanged(); }
    catch (e) { if ((e as Error).message !== "login") setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const fmt = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return (
    <article className={`rounded-2xl border p-4 ${s.status === "done" ? "border-emerald-300/40 bg-emerald-500/[0.06]" : "border-white/10 bg-[#15132c]"}`}>
      <p className="text-[11px] font-bold uppercase tracking-[.15em] text-fuchsia-200">{s.goal}</p>
      <h3 className="mt-1 text-base font-bold">{s.step} <span className="text-sm font-normal text-slate-300">· {t("até {date}", { date: ddmm(s.dueOn) })}</span></h3>
      <p className="mt-1 text-sm text-slate-300">{s.status === "done" ? `✅ ${t("Concluído. {name} viu a celebração no link.", { name: s.supporter })}` : s.acceptedAt ? `💜 ${t("{name} topou acompanhar", { name: s.supporter })}` : s.expired ? t("O link venceu.") : `⏳ ${t("Esperando {name} abrir o link", { name: s.supporter })}`}</p>
      {s.replies.filter(r => r.kind !== "accept").length > 0 && (
        <ul className="mt-3 space-y-2">
          {s.replies.filter(r => r.kind !== "accept").map(r => (
            <li key={r.id} className="flex items-start gap-2 rounded-xl bg-white/[0.04] p-2 text-sm">
              <span className="min-w-0 flex-1">{r.kind === "meet" ? <>📅 <strong>{r.name ?? s.supporter}</strong> {t("combinou:")} {fmt.format(new Date(r.meetAt!))}</> : <>💬 <strong>{r.name ?? s.supporter}</strong>: {r.body}</>}</span>
              <button type="button" disabled={busy} onClick={() => void act("hide", r.id)} className="shrink-0 text-[11px] text-slate-400 underline"><T>{"Esconder"}</T></button>
            </li>
          ))}
        </ul>
      )}
      {s.status === "open" && !s.expired && (
        <div className="mt-3 grid gap-2">
          <button type="button" disabled={busy} onClick={() => void act("done")} className="min-h-11 rounded-xl bg-emerald-500 text-sm font-bold text-emerald-950 disabled:opacity-50">🎉 <T>{"Concluí o passo"}</T></button>
          <div className="flex gap-2">
            <a href={s.whatsapp} target="_blank" rel="noopener noreferrer" className="grid min-h-10 flex-1 place-items-center rounded-xl border border-white/15 text-xs text-slate-200"><T>{"Reenviar convite"}</T></a>
            <button type="button" disabled={busy} onClick={() => { if (window.confirm(t("Cancelar este passo? O link deixa de funcionar."))) void act("cancel"); }} className="min-h-10 rounded-xl px-3 text-xs text-slate-400 underline"><T>{"Cancelar"}</T></button>
          </div>
        </div>
      )}
      {s.status === "done" && <a href={`https://wa.me/?text=${encodeURIComponent(`${CELEBRATION} 💜\n${s.link}`)}`} target="_blank" rel="noopener noreferrer" className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-emerald-300/40 text-sm font-semibold text-emerald-100">{t("Contar para {name} pelo WhatsApp", { name: s.supporter })}</a>}
    </article>
  );
}

function Celebration({ step, onClose }: { step: Step; onClose: () => void }) {
  const t = useT();
  return (
    <div role="dialog" aria-modal="true" aria-label={t("Celebração")} className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4 backdrop-blur">
      <div className="w-full max-w-sm rounded-3xl border border-fuchsia-300/40 bg-gradient-to-br from-fuchsia-700/40 via-violet-900/80 to-[#0b0820] p-6 text-center">
        <p className="text-5xl" aria-hidden="true">🎉</p>
        <h2 className="mt-3 text-2xl font-black"><T>{CELEBRATION}</T></h2>
        <p className="mt-2 text-sm text-violet-100">{t("Você deu o primeiro passo: {step}.", { step: step.step })}</p>
        <a href={`https://wa.me/?text=${encodeURIComponent(`${CELEBRATION} 💜\n${step.link}`)}`} target="_blank" rel="noopener noreferrer" className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-emerald-500 font-bold text-emerald-950">{t("Contar para {name} pelo WhatsApp", { name: step.supporter })}</a>
        <button type="button" onClick={onClose} className="mt-3 text-sm text-slate-300 underline"><T>{"Fechar"}</T></button>
      </div>
    </div>
  );
}
