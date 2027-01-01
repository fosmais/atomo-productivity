"use client";

import { T, useLocale, useT } from "@/components/i18n";
import AgendaCard from "@/components/agenda-card";
import ReminderCard from "@/components/reminder-card";
import type { ChatDeal } from "@/lib/mika-chat/deal";
import { saysYes, type Reminder } from "@/lib/mika-chat/reminder";
import AgendaChangeCard from "@/components/agenda-change-card";
import type { AgendaChange } from "@/lib/mika-chat/agenda-changes";
import type { AgendaItem } from "@/lib/mika-chat/agenda-items";
import PushToggle from "@/components/push-toggle";
import RoutineTestButton from "@/components/routine-test-button";
import { scheduleLabel } from "@/lib/routines/templates";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { fallbackHelpAnswer } from "@/lib/support/mika-knowledge";
import AskMika from "@/app/resolve/ask-mika";
import { saveCloudPlan } from "@/lib/plan-cloud";
import CompanionChat from "@/components/companion-chat";
import { createClient } from "@/lib/supabase/client";

// Loaded only when a group plan is asked: the chat is on every page.
const DealCard = dynamic(() => import("@/components/deal-card"), { ssr: false });

type Msg = { role: "user" | "assistant"; text: string };
type TicketDraft = { subject: string; summary: string; category: "general" | "billing" };
type Plan = { plan: string; planName: string; status: string; until: string | null; renews: boolean; paid: boolean; firstPaidAt: string | null; refundEligible: boolean };
type Charge = { value: number; dueDate: string; overdue: boolean; invoiceUrl: string | null; pix: { payload: string; image: string | null; expiresAt: string | null } | null } | null;
type Handoff =
  | { route: "concierge"; request: string }
  | { route: "lesson"; topic: string }
  | { route: "task"; title: string; dueDate: string | null; priority: "Alta" | "Média" | "Normal" }
  | { route: "agenda"; items: AgendaItem[] }
  | { route: "reminder"; reminder: Reminder }
  | { route: "deal"; deal: ChatDeal }
  | { route: "agenda_change"; changes: AgendaChange[] }
  | { route: "journey"; goal: string }
  | { route: "routine"; title: string; message: string; mode?: "lembrete" | "inteligente"; hour: number; weekday: number | null };
type SelfService = { kind: "pay"; plan: Plan; charge: Charge } | { kind: "plan_status" | "cancel_renewal" | "refund"; plan: Plan };
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateBR = (iso: string | null) => iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00-03:00` : iso)) : "";

const SUGGESTIONS_GUEST = ["Quais são os planos?", "Como funciona o Modo Concurso?", "Posso pagar com Pix?"];
const SUGGESTIONS_USER = ["Churrasco com a turma, sábado ou domingo", "Jantar sexta às 20h, italiano", "Me ensina juros compostos", "Toda segunda 8h, me lembre da academia", "Anotar: pagar o IPVA amanhã"];

const agendaKey = (items: AgendaItem[]) => items.map(i => `${i.title}${i.date}${i.time}`).join("|");

/** MIKA help desk: answers first, and opens a support ticket (with the user's confirmation) when needed. */
export default function MikaHelpDesk({ page, onStartFree }: { page: string; onStartFree?: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"help" | "talk">("help");
  const [talk, setTalk] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [firstName, setFirstName] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [confirm, setConfirm] = useState(0);
  const [loading, setLoading] = useState(false);
  const [ticket, setTicket] = useState<TicketDraft | null>(null);
  const [sending, setSending] = useState(false);
  const [protocol, setProtocol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState<SelfService | null>(null);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [handoffState, setHandoffState] = useState<"" | "working" | "done" | string>("");
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [quick, setQuick] = useState<string[]>([]);
  const [serviceState, setServiceState] = useState<"" | "working" | "done" | "copied">("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || authed !== null) return;
    fetch("/api/support/tickets", { cache: "no-store" }).then(r => setAuthed(r.ok)).catch(() => setAuthed(false));
    // First name for a warmer hello (from the session; never sent anywhere).
    createClient().auth.getUser().then(({ data }) => {
      const full = data.user?.user_metadata?.full_name;
      if (typeof full === "string" && full.trim()) setFirstName(full.trim().split(/\s+/)[0].slice(0, 30));
    }).catch(() => undefined);
  }, [open, authed]);
  // Any page can open the MIKA chat (e.g. the "Peça à MIKA" box on Você), optionally with a draft.
  useEffect(() => {
    const onOpen = (e: Event) => { const text = (e as CustomEvent<string>).detail; setOpen(true); if (typeof text === "string" && text) setDraft(text.slice(0, 500)); };
    const onTalk = () => { setOpen(true); setMode("talk"); };
    window.addEventListener("myryra:open-mika", onOpen);
    window.addEventListener("myryra:open-companion", onTalk);
    // Push "A MIKA quer saber" opens /hoje#conversar straight into the conversation.
    if (window.location.hash === "#conversar") {
      const params = new URLSearchParams(window.location.search);
      const checkin = params.get("checkin");
      params.delete("checkin");
      const rest = params.toString();
      window.history.replaceState(window.history.state, "", window.location.pathname + (rest ? `?${rest}` : ""));
      if (checkin && /^[0-9a-f-]{36}$/i.test(checkin)) queueMicrotask(() => void openCheckin(checkin));
      else queueMicrotask(onTalk);
    }
    // The 20h check-in ("A MIKA quer saber") continues here: the MIKA's question opens the chat, ready for the answer.
    async function openCheckin(journeyId: string) {
      setOpen(true); setMode("help");
      const day = await fetch("/api/mika/today", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null) as { nextMissions?: { journeyId: string; journeyTitle: string; title: string }[] } | null;
      const list = day?.nextMissions ?? [];
      const m = list.find(x => x.journeyId === journeyId) ?? list[0];
      const step = m ? m.title.replace(/^(Semana|Mês) \d+: /, "") : "";
      setMessages([{ role: "assistant", text: m
        ? t("Como está \"{dream}\"? 💜 O próximo passo é: {step}. Me conta: já começou, travou em algo ou quer que eu te ajude a fazer agora?", { dream: m.journeyTitle, step })
        : t("Como estão os seus sonhos? 💜 Me conta como foi o seu dia que eu te ajudo com o próximo passo.") }]);
      setQuick([t("Já comecei"), t("Travei nesse passo"), t("Me ajuda a fazer agora")]);
    }
    return () => { window.removeEventListener("myryra:open-mika", onOpen); window.removeEventListener("myryra:open-companion", onTalk); };
  }, []);
  // "Conversar" (MIKA Companheira) appears only for people in the pilot.
  useEffect(() => {
    if (!open || !authed || talk) return;
    let alive = true;
    fetch("/api/mika/companion", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j?.available) setTalk(true); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open, authed, talk]);
  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages, ticket, protocol, open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function ask(question: string) {
    if (loading) return;
    // "Sim" with a reminder or a group plan on the screen is the confirmation itself.
    if ((handoff?.route === "reminder" || handoff?.route === "deal") && saysYes(question)) { setMessages(m => [...m, { role: "user", text: question }]); setConfirm(n => n + 1); return; }
    const next: Msg[] = [...messages, { role: "user", text: question }];
    setMessages(next); setLoading(true); setError(null); setProtocol(null); setService(null); setServiceState(""); setHandoff(null); setConfirm(0); setHandoffState(""); setRoutineId(null); setQuick([]);
    let svc: SelfService | null = null;
    let route: Handoff | null = null;
    let reply = fallbackHelpAnswer(question).answer;
    let suggestion: TicketDraft | null = null;
    try {
      if (authed) {
        const r = await fetch("/api/support/mika", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ messages: next.slice(-8), page }) });
        const data = await r.json().catch(() => null);
        if (r.ok && data?.answer) {
          reply = data.answer;
          if (data.selfService && typeof data.selfService.kind === "string") svc = data.selfService as SelfService;
          if (data.handoff && typeof data.handoff.route === "string") route = data.handoff as Handoff;
          if (Array.isArray(data.quickReplies)) setQuick((data.quickReplies as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 3));
          if (data.needsTicket && data.ticket) suggestion = { subject: data.ticket.subject, summary: data.ticket.summary, category: data.category === "billing" ? "billing" : "general" };
        }
      } else {
        const r = await fetch("/api/public/myka", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
        const data = await r.json().catch(() => null);
        if (r.ok && typeof data?.reply === "string") reply = data.reply;
      }
    } catch { /* fallback answer stays */ }
    if (!suggestion && authed && !svc && !route) {
      const fb = fallbackHelpAnswer(question);
      if (fb.needsTicket) suggestion = { subject: question.slice(0, 80), summary: next.filter(m => m.role === "user").map(m => m.text).join("\n").slice(0, 1200), category: fb.category };
    }
    setMessages(m => [...m, { role: "assistant", text: reply }]);
    setTicket(suggestion);
    setService(svc);
    setHandoff(route);
    setLoading(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = draft.trim().slice(0, 500);
    if (!q) return;
    setDraft(""); void ask(q);
  }

  async function openTicket() {
    if (!ticket) return;
    setSending(true); setError(null);
    try {
      const transcript = messages.map(m => `${m.role === "user" ? "Usuário" : "MIKA"}: ${m.text}`).join("\n");
      const message = `${ticket.summary}\n\n— Conversa com a MIKA —\n${transcript}`.slice(0, 1500);
      const r = await fetch("/api/support/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ subject: ticket.subject, message, category: ticket.category }) });
      const data = await r.json().catch(() => null);
      if (!r.ok || !data?.protocol) throw new Error(data?.error ?? "Não foi possível abrir o chamado.");
      setProtocol(data.protocol); setTicket(null);
      setMessages(m => [...m, { role: "assistant", text: `Chamado aberto! Protocolo ${data.protocol}. Nosso time vai responder por e-mail e você acompanha pelo painel.` }]);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível abrir o chamado."); }
    finally { setSending(false); }
  }

  async function cancelRenewal() {
    setServiceState("working"); setError(null);
    try {
      const r = await fetch("/api/billing/subscription/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não foi possível cancelar agora.");
      setServiceState("done");
      setMessages(m => [...m, { role: "assistant", text: "Pronto: a renovação foi cancelada. Você continua com o plano até o fim do período já pago e não haverá novas cobranças. 💜" }]);
    } catch (e) { setServiceState(""); setError(e instanceof Error ? e.message : "Não foi possível cancelar agora."); }
  }
  async function requestRefund(plan: Plan) {
    setServiceState("working"); setError(null);
    try {
      const message = `Pedido de reembolso dentro de 7 dias (direito de desistência).\nPlano: ${plan.planName}\nPrimeiro pagamento: ${dateBR(plan.firstPaidAt)}\nAcesso até: ${dateBR(plan.until)}\nSolicitado pela MIKA no chat.`;
      const r = await fetch("/api/support/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: `Reembolso (7 dias) — Plano ${plan.planName}`, message, category: "billing" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.protocol) throw new Error(j.error || "Não foi possível registrar agora.");
      setServiceState("done"); setProtocol(j.protocol);
      setMessages(m => [...m, { role: "assistant", text: `Pedido de reembolso registrado com prioridade (protocolo ${j.protocol}). Você recebe a confirmação por e-mail, e o estorno volta pelo mesmo meio de pagamento após a aprovação do time.` }]);
    } catch (e) { setServiceState(""); setError(e instanceof Error ? e.message : "Não foi possível registrar agora."); }
  }
  async function createTask(h: Extract<Handoff, { route: "task" }>) {
    setHandoffState("working");
    try {
      await saveCloudPlan("Tarefas manuais", [{ id: crypto.randomUUID(), title: h.title, priority: h.priority, dueDate: h.dueDate, completed: false }]);
      window.dispatchEvent(new Event("myryra:tasks-updated"));
      setHandoffState("done");
    } catch (e) { setHandoffState(e instanceof Error ? e.message : "Não foi possível criar a tarefa."); }
  }
  async function createRoutine(h: Extract<Handoff, { route: "routine" }>) {
    setHandoffState("working");
    const r = await fetch("/api/mika/routines", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ template: "personalizada", title: h.title, message: h.message, mode: h.mode ?? "lembrete", hour: h.hour, weekday: h.weekday }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) setRoutineId(((j as { routine?: { id?: string } }).routine?.id) ?? null);
    setHandoffState(r?.ok ? "done" : ((j as { error?: string }).error ?? "Não foi possível criar a rotina agora."));
  }
  async function copyPix(payload: string) {
    try { await navigator.clipboard.writeText(payload); setServiceState("copied"); } catch { setError("Não consegui copiar. Selecione o código e copie manualmente."); }
  }

  const suggestions = authed ? SUGGESTIONS_USER : SUGGESTIONS_GUEST;
  const welcome: Msg = { role: "assistant", text: authed ? (firstName ? t("Oi, {name}! 💜 No que posso te ajudar hoje?", { name: firstName }) : t("Oi! 💜 No que posso te ajudar hoje?")) : t("Oi! Sou a MIKA 💜 Posso tirar dúvidas sobre a MYRYRA, os planos e como começar.") };
  const shown = authed === null ? messages : [welcome, ...messages];
  return (
    <div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 z-50 lg:bottom-6 lg:right-6">
      {open && (
        <section id="mika-help-desk" role="dialog" aria-label={t("Ajuda e suporte da MIKA")} className="mb-3 flex h-[min(600px,calc(100dvh-9rem))] w-[min(94vw,420px)] flex-col overflow-hidden rounded-2xl border border-violet-400/35 bg-[#100d22] text-sm text-slate-100 shadow-2xl shadow-violet-950/60">
          <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <img src="/myka-transparente.png" alt="" className="h-9 w-9 rounded-full bg-violet-500/15 object-contain" />
            <div className="min-w-0 flex-1"><p className="font-semibold"><T>{"MIKA"}</T></p><p className="text-xs text-emerald-300">● {authed ? t("Peça qualquer coisa: resolver, aprender, anotar, planejar ou suporte") : t("Tira dúvidas sobre a MYRYRA")}</p></div>
            <button type="button" onClick={() => setOpen(false)} aria-label={t("Fechar ajuda")} className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10">✕</button>
          </header>
          {talk && (
            <div role="tablist" aria-label={t("Modo da MIKA")} className="flex gap-1 border-b border-white/10 px-3 py-2 text-xs">
              <button type="button" role="tab" aria-selected={mode === "help"} onClick={() => setMode("help")} className={`min-h-9 flex-1 rounded-lg ${mode === "help" ? "bg-violet-500/25 text-white" : "text-slate-300 hover:bg-white/5"}`}><T>{"✦ Pedidos e suporte"}</T></button>
              <button type="button" role="tab" aria-selected={mode === "talk"} onClick={() => setMode("talk")} className={`min-h-9 flex-1 rounded-lg ${mode === "talk" ? "bg-violet-500/25 text-white" : "text-slate-300 hover:bg-white/5"}`}><T>{"💬 Conversar"}</T></button>
            </div>
          )}
          {talk && mode === "talk" ? <CompanionChat /> : <>
          <div role="log" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {shown.map((m, i) => <p key={i} className={m.role === "user" ? "ml-8 rounded-2xl rounded-br-sm bg-violet-600/60 px-3 py-2 text-white" : "mr-6 rounded-2xl rounded-bl-sm bg-white/[0.06] px-3 py-2"}>{m.text}</p>)}
            {loading && <p className="mr-6 w-16 rounded-2xl bg-white/[0.06] px-3 py-2 text-slate-400" aria-label={t("MIKA digitando")}>•••</p>}
            {handoff && authed && (
              handoff.route === "concierge" ? <AskMika key={handoff.request} initial={handoff.request} compact autoAsk />
              : handoff.route === "reminder" ? <ReminderCard key={`${handoff.reminder.title}${handoff.reminder.at}`} reminder={handoff.reminder} confirm={confirm} onSaved={text => setMessages(m => [...m, { role: "assistant", text }])} />
              : handoff.route === "deal" ? <DealCard key={JSON.stringify(handoff.deal)} deal={handoff.deal} firstName={firstName} confirm={confirm} onSaved={text => setMessages(m => [...m, { role: "assistant", text }])} />
              : handoff.route === "agenda_change" ? <AgendaChangeCard key={handoff.changes.map(c => `${c.id}${c.action}${c.date}${c.time}`).join("|")} changes={handoff.changes} onDone={text => setMessages(m => [...m, { role: "assistant", text }])} />
              : handoff.route === "agenda" ? <AgendaCard key={agendaKey(handoff.items)} items={handoff.items} onSaved={text => setMessages(m => [...m, { role: "assistant", text }])} />
              : !["lesson", "journey", "routine", "task"].includes(handoff.route) ? <button type="button" onClick={() => window.location.reload()} className="min-h-11 w-full rounded-2xl border border-violet-400/40 bg-violet-500/[0.08] p-3 text-left text-sm"><T>{"Este cartão é da versão nova. Toque para atualizar o MYRYRA e peça de novo."}</T></button>
              : <div className="rounded-2xl border border-violet-400/40 bg-violet-500/[0.08] p-3 text-sm">
                  {handoff.route === "lesson" && <><p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{"✎ Ensina"}</T></p><p className="mt-1 font-semibold">Aula: {handoff.topic}</p>
                    <Link href={`/mika-professora?topic=${encodeURIComponent(handoff.topic)}`} className="mt-2 flex h-10 items-center justify-center rounded-lg bg-violet-600 font-semibold"><T>{"Começar a aula"}</T></Link></>}
                  {handoff.route === "journey" && <><p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{"◈ Planeja"}</T></p><p className="mt-1 font-semibold">{t("Novo sonho: {goal}", { goal: handoff.goal })}</p>
                    <p className="text-xs text-slate-300"><T>{"A MIKA monta a jornada com missões semanais e a primeira cabe no seu dia de hoje."}</T></p>
                    <Link href={`/journey?goal=${encodeURIComponent(handoff.goal)}#journey-create`} className="mt-2 flex h-10 items-center justify-center rounded-lg bg-violet-600 font-semibold"><T>{"Montar meu plano"}</T></Link></>}
                  {handoff.route === "routine" && <><p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{handoff.mode === "inteligente" ? "✨ Rotina inteligente" : "🤖 Lembrete da MIKA"}</T></p><p className="mt-1 font-semibold">{handoff.title}</p>
                    {handoff.mode === "inteligente"
                      ? <><p className="mt-1 text-xs text-slate-300"><T>{"O que vai acontecer:"}</T> <strong className="text-white">{scheduleLabel(handoff, locale).toLowerCase()}</strong><T>{", a MIKA olha os seus dados no MYRYRA, faz isto e te manda o resultado no celular:"}</T></p>
                        <div className="mt-1 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2"><p className="text-[11px] font-semibold text-violet-200">✨ {handoff.title}</p><p className="text-xs text-slate-100">{handoff.message}</p></div></>
                      : <><p className="mt-1 text-xs text-slate-300"><T>{"O que vai acontecer:"}</T> <strong className="text-white">{scheduleLabel(handoff, locale).toLowerCase()}</strong><T>{", a MIKA manda esta notificação no seu celular:"}</T></p>
                        <div className="mt-1 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2"><p className="text-[11px] font-semibold text-violet-200">🤖 {handoff.title}</p><p className="text-xs text-slate-100">{handoff.message}</p></div></>}
                    {handoffState === "done" ? <div className="mt-2 space-y-2"><p className="text-emerald-200"><T>{"Rotina criada e ligada ✓"}</T></p>
                        <p className="text-xs text-slate-300"><T>{"Para chegar, os avisos precisam estar ligados neste aparelho:"}</T></p>
                        <div className="flex flex-wrap items-start gap-2"><PushToggle compact />{routineId && <RoutineTestButton id={routineId} smart={handoff.mode === "inteligente"} />}</div>
                        <Link href="/rotinas" className="block text-xs underline"><T>{"Mudar horário, desligar ou apagar em Rotinas"}</T></Link></div>
                      : <button type="button" disabled={handoffState === "working"} onClick={() => void createRoutine(handoff)} className="mt-2 h-10 w-full rounded-lg bg-violet-600 font-semibold disabled:opacity-50"><T>{handoffState === "working" ? "Criando..." : "Criar e ligar esta rotina"}</T></button>}
                    {handoffState && handoffState !== "done" && handoffState !== "working" && <p role="alert" className="mt-1 text-xs text-rose-200">{t(handoffState)}{handoffState.includes("plano") && <> <Link href="/planos" className="underline"><T>{"Ver planos"}</T></Link></>}</p>}</>}
                  {handoff.route === "task" && <><p className="text-xs font-semibold uppercase tracking-wider text-violet-200"><T>{"▦ Organiza"}</T></p><p className="mt-1 font-semibold">✅ {handoff.title}</p>
                    <p className="text-xs text-slate-300">{handoff.dueDate ? t("Para {date}", { date: dateBR(handoff.dueDate) }) : t("Sem data")} · {t("prioridade {p}", { p: t(handoff.priority) })}</p>
                    {handoffState === "done" ? <p className="mt-2 text-emerald-200"><T>{"Tarefa criada ✓"}</T> <Link href="/dashboard#vyra-tasks" className="underline"><T>{"Ver no Organiza"}</T></Link></p>
                      : <button type="button" disabled={handoffState === "working"} onClick={() => void createTask(handoff)} className="mt-2 h-10 w-full rounded-lg bg-violet-600 font-semibold disabled:opacity-50"><T>{handoffState === "working" ? "Criando..." : "Criar tarefa"}</T></button>}
                    {handoffState && handoffState !== "done" && handoffState !== "working" && <p role="alert" className="mt-1 text-xs text-rose-200">{handoffState}</p>}</>}
                </div>
            )}
            {service && authed && (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/[0.07] p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200"><T>{"Sua conta"}</T></p>
                <p className="mt-1"><strong>{t("Plano {plan}", { plan: service.plan.planName })}</strong>{service.plan.paid && service.plan.until ? <> · {t("até {date}", { date: dateBR(service.plan.until) })}</> : null}{service.plan.paid && <span className="text-slate-300"> · {service.plan.renews ? t("renova automaticamente") : t("não renova")}</span>}</p>
                {service.kind === "pay" && (service.charge ? (
                  <div className="mt-3 space-y-2">
                    <p>{service.charge.overdue ? <span className="font-semibold text-rose-300"><T>{"Vencida"}</T></span> : t("Em aberto")}: <strong>{brl(service.charge.value)}</strong> · {t("vencimento {date}", { date: dateBR(service.charge.dueDate) })}</p>
                    {service.charge.pix?.image && <img src={`data:image/png;base64,${service.charge.pix.image}`} alt={t("QR code Pix para pagamento")} className="h-40 w-40 rounded-lg bg-white p-1" />}
                    {service.charge.pix && <button type="button" onClick={() => void copyPix(service.charge!.pix!.payload)} className="h-9 w-full rounded-lg bg-emerald-500 text-sm font-semibold text-emerald-950"><T>{serviceState === "copied" ? "Código Pix copiado ✓" : "Copiar Pix copia e cola"}</T></button>}
                    {service.charge.invoiceUrl && <a href={service.charge.invoiceUrl} target="_blank" rel="noopener noreferrer" className="block text-center text-xs text-violet-200 underline"><T>{"Pagar com cartão ou boleto (página segura do Asaas)"}</T></a>}
                    <p className="text-[11px] text-slate-400"><T>{"Assim que o pagamento for confirmado, seu plano é liberado automaticamente."}</T></p>
                  </div>
                ) : <p className="mt-2 text-slate-300">{service.plan.paid ? t("Não há cobrança em aberto. Está tudo em dia! 🎉") : t("Você está no plano Free, sem cobranças.")} {!service.plan.paid && <Link href="/planos" className="text-violet-200 underline"><T>{"Ver planos"}</T></Link>}</p>)}
                {service.kind === "plan_status" && !service.plan.paid && <p className="mt-2 text-slate-300"><T>{"Para mais jornadas e conversas com a MIKA,"}</T> <Link href="/planos" className="text-violet-200 underline"><T>{"veja os planos"}</T></Link>.</p>}
                {service.kind === "cancel_renewal" && (!service.plan.paid ? <p className="mt-2 text-slate-300"><T>{"Você está no plano Free: não há renovação para cancelar."}</T></p>
                  : !service.plan.renews ? <p className="mt-2 text-slate-300">{t("A renovação já está cancelada. Você usa o plano até {date}.", { date: dateBR(service.plan.until) })}</p>
                  : serviceState === "done" ? <p className="mt-2 text-emerald-200"><T>{"Renovação cancelada ✓"}</T></p>
                  : <div className="mt-2 space-y-2"><p className="text-slate-300">{t("Se cancelar, você continua com o {plan} até {date} e não haverá novas cobranças. Nada é apagado.", { plan: service.plan.planName, date: dateBR(service.plan.until) })}</p>
                      <button type="button" disabled={serviceState === "working"} onClick={() => void cancelRenewal()} className="h-9 w-full rounded-lg border border-rose-300/60 text-sm font-semibold text-rose-100 disabled:opacity-50"><T>{serviceState === "working" ? "Cancelando..." : "Confirmar cancelamento da renovação"}</T></button></div>)}
                {service.kind === "refund" && (service.plan.refundEligible ? (serviceState === "done" ? <p className="mt-2 text-emerald-200"><T>{"Pedido de reembolso registrado ✓"}</T></p>
                  : <div className="mt-2 space-y-2"><p className="text-slate-300">{t("Você está dentro dos 7 dias do primeiro pagamento ({date}): o reembolso é integral, pelo direito de desistência.", { date: dateBR(service.plan.firstPaidAt) })}</p>
                      <button type="button" disabled={serviceState === "working"} onClick={() => void requestRefund(service.plan)} className="h-9 w-full rounded-lg bg-amber-400 text-sm font-semibold text-slate-900 disabled:opacity-50"><T>{serviceState === "working" ? "Registrando..." : "Pedir reembolso"}</T></button></div>)
                  : <p className="mt-2 text-slate-300">{service.plan.paid ? t("O prazo de 7 dias para desistência terminou (primeiro pagamento em {date}). Você pode cancelar a renovação; se quiser, abro um chamado para o time avaliar.", { date: dateBR(service.plan.firstPaidAt) }) : t("Não encontrei pagamentos na sua conta.")}{service.plan.paid && <> <button type="button" onClick={() => setTicket({ subject: "Pedido de reembolso fora do prazo", summary: "Pedido de reembolso após 7 dias. Avaliar caso.", category: "billing" })} className="text-violet-200 underline"><T>{"Abrir chamado"}</T></button></>}</p>)}
              </div>
            )}
            {ticket && authed && (
              <div className="rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-200"><T>{"Abrir chamado com o time"}</T></p>
                <label className="mt-2 block text-xs text-slate-300"><T>{"Assunto"}</T><input value={ticket.subject} maxLength={160} onChange={e => setTicket({ ...ticket, subject: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-black/30 px-2 text-sm text-white" /></label>
                <label className="mt-2 block text-xs text-slate-300"><T>{"Resumo"}</T><textarea value={ticket.summary} maxLength={1200} rows={4} onChange={e => setTicket({ ...ticket, summary: e.target.value })} className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 p-2 text-sm text-white" /></label>
                <p className="mt-1 text-[11px] text-slate-400"><T>{"A conversa acima vai junto. Não inclua senhas ou dados de cartão."}</T></p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={sending || ticket.subject.trim().length < 3 || ticket.summary.trim().length < 10} onClick={() => void openTicket()} className="h-9 flex-1 rounded-lg bg-amber-400 font-semibold text-slate-900 disabled:opacity-50"><T>{sending ? "Abrindo..." : "Abrir chamado"}</T></button>
                  <button type="button" onClick={() => setTicket(null)} className="h-9 rounded-lg border border-white/15 px-3 text-slate-300"><T>{"Agora não"}</T></button>
                </div>
              </div>
            )}
            {!authed && authed !== null && messages.length > 1 && (
              <p className="rounded-xl bg-white/[0.04] p-3 text-xs text-slate-300"><T>{"Para abrir um chamado,"}</T> <Link href="/login" className="font-semibold text-violet-300 underline"><T>{"entre na sua conta"}</T></Link> <T>{"ou escreva para"}</T> <a href="mailto:support@myryra.com" className="text-violet-300 underline"><T>{"support@myryra.com"}</T></a>.</p>
            )}
            {!loading && quick.length > 0 && <div className="flex flex-wrap gap-2">{quick.map(q => <button key={q} type="button" onClick={() => void ask(q)} className="rounded-full border border-violet-400/40 bg-violet-500/10 px-3 py-1.5 text-left text-xs text-violet-100 hover:bg-violet-600/25">{q}</button>)}</div>}
            {protocol && <p className="text-center text-xs text-emerald-300">✓ Protocolo {protocol}</p>}
            {error && <p role="alert" className="text-xs text-rose-300">{t(error)}</p>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-white/10 p-3">
            {messages.length === 0 && <div className="mb-2 flex flex-wrap gap-2">{suggestions.map(s => <button key={s} type="button" onClick={() => void ask(t(s))} className="rounded-full border border-violet-400/30 px-3 py-1 text-xs text-violet-200 hover:bg-violet-600/20">{t(s)}</button>)}</div>}
            {!authed && onStartFree && <button type="button" onClick={() => { setOpen(false); onStartFree(); }} className="mb-2 h-9 w-full rounded-lg bg-white/[0.06] text-xs font-semibold text-violet-100 hover:bg-white/10"><T>{"Criar minha conta grátis"}</T></button>}
            <form onSubmit={submit} className="flex gap-2">
              <input aria-label={t("Escreva para a MIKA")} value={draft} maxLength={500} onChange={e => setDraft(e.target.value)} placeholder={authed ? t("Descreva sua dúvida ou problema...") : t("Pergunte à MIKA...")} className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-base text-white outline-none focus:border-violet-400" />
              <button type="submit" disabled={!draft.trim() || loading} className="h-10 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-50"><T>{"Enviar"}</T></button>
            </form>
            <p className="mt-2 text-[11px] text-slate-500">Nunca informe senhas, códigos de verificação ou dados de cartão.{authed && <> · <Link href="/dashboard#vyra-ai" className="text-violet-300 underline"><T>{"Conversa completa com a MIKA"}</T></Link></>}</p>
          </div>
          </>}
        </section>
      )}
      <div className="flex justify-end">
        <button type="button" aria-expanded={open} aria-controls="mika-help-desk" onClick={() => setOpen(v => !v)} className="rounded-full border border-violet-300/40 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/50 transition hover:scale-[1.03]"><T>{open ? "✕ Fechar" : "✦ MIKA"}</T></button>
      </div>
    </div>
  );
}
