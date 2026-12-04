"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Session = { id: string; journey_id: string | null; topic: string; level: string; status: string; created_at: string; duration_minutes?: number; scheduled_at?: string | null };
type Message = { role: "user" | "assistant"; content: string };
type Journey = { id: string; title: string; status: string };
type Lesson = { title: string; objective: string; durationMinutes: number; activities: string[]; assessment: string };

export default function MikaProfessorPage() {
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [journeyId, setJourneyId] = useState("");
  const [learningMode, setLearningMode] = useState<"independent" | "existing">("independent");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [saveWarning, setSaveWarning] = useState("");
  const [historyOutOfSync, setHistoryOutOfSync] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("iniciante");
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [scheduledAt, setScheduledAt] = useState("");
  const [rescheduleInputs, setRescheduleInputs] = useState<Record<string, string>>({});
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/journeys", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Não foi possível carregar suas jornadas.");
        setJourneys((json.journeys ?? []).filter((j: Journey) => j.status === "active"));
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Falha ao carregar jornadas."); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    // Reset dependent session state when the selected journey changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessions([]); setSessionId(""); setHistoryError(""); setHistoryReady(false); setHistoryLoading(true);

    const controller = new AbortController();
    fetch("/api/mika/lessons/sessions" + (journeyId ? "?journeyId=" + encodeURIComponent(journeyId) : ""), { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Histórico indisponível.");
        if (!controller.signal.aborted) { setSessions(json.sessions ?? []); setHistoryReady(true); }
      }).catch((e) => { if (!controller.signal.aborted) setHistoryError(e instanceof Error ? e.message : "Histórico indisponível."); })
      .finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [journeyId]);

  async function deleteSession(session: Session) {
    if (historyBusy || chatBusy || busy || !window.confirm("Excluir definitivamente esta aula e todas as mensagens? Esta ação não pode ser desfeita.")) return;
    setHistoryBusy(true); setError("");
    try {
      const response = await fetch("/api/mika/lessons/delete?sessionId=" + encodeURIComponent(session.id), { method: "DELETE" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Não foi possível excluir a aula.");
      setSessions((current) => current.filter((item) => item.id !== session.id));
      if (sessionId === session.id) { setSessionId(""); setLesson(null); setMessages([]); setAnswer(""); }
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao excluir aula."); }
    finally { setHistoryBusy(false); }
  }

  async function updateSchedule(session: Session, clear = false) {
    if (historyBusy || chatBusy || busy) return;
    const selected = rescheduleInputs[session.id] ?? "";
    // Validation happens only on a user action; wall-clock time is required here.
    // eslint-disable-next-line react-hooks/purity
    if (!clear && (!selected || !Number.isFinite(Date.parse(selected)) || Date.parse(selected) < Date.now() + 60000 || Date.parse(selected) > Date.now() + 366 * 86400000)) {
      setError("Escolha uma data válida, entre um minuto e 366 dias a partir de agora."); return;
    }
    setHistoryBusy(true); setError("");
    try {
      const response = await fetch("/api/mika/lessons/schedule", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, scheduledAt: clear ? null : new Date(selected).toISOString() }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Não foi possível atualizar o agendamento.");
      setSessions((current) => current.map((item) => item.id === session.id ? { ...item, scheduled_at: json.session.scheduled_at } : item));
      setRescheduleInputs((current) => ({ ...current, [session.id]: "" }));
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao atualizar agendamento."); }
    finally { setHistoryBusy(false); }
  }

  async function resumeSession(session: Session) {
    if (historyBusy || chatBusy || busy) return;
    setHistoryBusy(true); setError("");
    try {
      const response = await fetch("/api/mika/lessons/messages?sessionId=" + encodeURIComponent(session.id), { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Não foi possível retomar a aula.");
      setTopic(session.topic); setLevel(session.level); setSessionId(session.id); setSaveWarning(""); setHistoryOutOfSync(false); setCopyFeedback("");
      setLesson({ title: "Aula: " + session.topic, objective: "Continuar a aula anterior", durationMinutes: session.duration_minutes ?? durationMinutes, activities: [], assessment: "Continue sua conversa com a MIKA." });
      setMessages((json.messages ?? []).map((m: Message) => ({ role: m.role, content: m.content })));
      setAnswer("");
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao retomar aula."); }
    finally { setHistoryBusy(false); }
  }

  async function propose() {
    if ((learningMode === "existing" && !journeyId) || (!journeyId && !topic.trim()) || busy || chatBusy || historyBusy || !historyReady) return;
    if (scheduledAt) {
      const time = Date.parse(scheduledAt);
      if (!Number.isFinite(time) || time < Date.now() + 60000 || time > Date.now() + 366 * 86400000) {
        setError("Escolha uma data válida, entre um minuto e 366 dias a partir de agora.");
        return;
      }
    }
    setBusy(true); setError(""); setSaveWarning(""); setHistoryOutOfSync(false); setHistoryError(""); setLesson(null); setMessages([]); setAnswer(""); setSessionId("");
    try {
      const response = await fetch("/api/mika/lessons/propose", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ journeyId: journeyId || null, topic, level, durationMinutes }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Não foi possível preparar a aula.");
      setLesson(json.lesson);
      const created = await fetch("/api/mika/lessons/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ journeyId: journeyId || null, topic: topic.trim() || journeys.find((j) => j.id === journeyId)?.title || "Aula", level, durationMinutes, ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}) }) });
      if (created.ok) { const result = await created.json(); setSessionId(result.session.id); setSessions((previous) => [result.session, ...previous]); }
      else { setHistoryError("Não foi possível criar o histórico da aula. A conversa fica bloqueada para evitar perda de respostas."); setError("A aula foi preparada, mas o salvamento está indisponível. Tente novamente após a liberação do banco."); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao preparar a aula.");
    } finally { setBusy(false); }
  }
  async function sendMessage(initialMessage?: string) {
    const message = (initialMessage ?? answer).trim();
    if (chatBusy) return;
    if (!lesson || !sessionId) {
      setError("A aula ainda nao possui uma sessao valida. Reabra ou prepare a aula novamente.");
      return;
    }
    if (historyOutOfSync) {
      setError("Reabra a aula pelo historico antes de continuar.");
      return;
    }
    if (!message || message.length > 2000) {
      setError("Informe uma mensagem valida de ate 2000 caracteres.");
      return;
    }
    setChatBusy(true); setError(""); setSaveWarning(""); setAnswer("");
    try {
      const response = await fetch("/api/mika/lessons/chat", {
        signal: AbortSignal.timeout(45000),
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(journeyId ? { journeyId } : {}), message, sessionId }),
      });
      const json = await response.json();
      if (!response.ok || typeof json.reply !== "string") throw new Error(json.error || "Não foi possível responder.");
      setMessages((current) => [...current, { role: "user", content: message }, { role: "assistant", content: json.reply }]);
      if (sessionId && !json.saved) {
        setHistoryOutOfSync(true);
        setSaveWarning(json.warning || "Não foi possível salvar esta resposta no histórico. Copie a resposta antes de sair.");
      }
    } catch (e) {
      setAnswer(message);
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        setHistoryOutOfSync(true);
        setError("A MIKA demorou para responder. Reabra a aula pelo historico antes de tentar novamente.");
        return;
      }
      setError(e instanceof Error ? e.message : "Falha na conversa.");
    } finally { setChatBusy(false); }
  }
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-xl space-y-5">
        <Link href="/journey" className="text-sm text-violet-300">← Voltar à Journey</Link>
        <header className="rounded-2xl border border-violet-400/30 bg-violet-950/40 p-5">
          <p className="text-xs uppercase tracking-widest text-violet-300">MYRYRA · MIKA</p>
          <h1 className="mt-2 text-2xl font-semibold">Sua professora, seu ritmo</h1>
          <p className="mt-2 text-sm text-slate-300">Aprenda qualquer assunto com a MIKA, com ou sem uma jornada. Escolha uma data e horário apenas quando desejar agendar a aula.</p>
        </header>
        <section className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5">

          <div className="space-y-3">
            <h2 className="font-semibold">Como você deseja aprender?</h2>
            <p className="text-xs text-slate-400">
              Escolha como deseja estudar com a MIKA.
            </p>

            <button
              type="button"
              disabled={busy || chatBusy || historyBusy}
              aria-pressed={learningMode === "independent"}
              onClick={() => {
                setLearningMode("independent");
                setJourneyId("");
                setLesson(null);
                setMessages([]);
                setSessionId("");
              }}
              className={`w-full rounded-xl border p-4 text-left ${learningMode === "independent" ? "border-violet-400 bg-violet-950/60" : "border-white/10 bg-slate-800"}`}
            >

    <span className="flex items-center gap-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: "#35205e", color: "#c4a1ff" }}
      >
        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 3 9 3 12 0v-5M22 10v7"/>
        </svg>
      </span>
      <strong className="flex-1">Iniciar uma aula independente</strong>
      <span aria-hidden="true" className="text-slate-400">
        &#8250;
      </span>
    </span>
              <p className="mt-1 text-xs text-slate-300">
                Aprenda qualquer assunto sem precisar criar uma jornada.
              </p>
            </button>

            <button
              type="button"
              disabled={busy || chatBusy || historyBusy}
              aria-pressed={learningMode === "existing"}
              onClick={() => {
                setLearningMode("existing");
                setLesson(null);
                setMessages([]);
                setSessionId("");
              }}
              className={`w-full rounded-xl border p-4 text-left ${learningMode === "existing" ? "border-violet-400 bg-violet-950/60" : "border-white/10 bg-slate-800"}`}
            >

    <span className="flex items-center gap-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: "#17364d", color: "#7dd3fc" }}
      >
        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="6" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M9 18h6a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h6"/>
        </svg>
      </span>
      <strong className="flex-1">Continuar uma jornada existente</strong>
      <span aria-hidden="true" className="text-slate-400">
        &#8250;
      </span>
    </span>
              <p className="mt-1 text-xs text-slate-300">
                Continue seu plano de aprendizagem com a MIKA.
              </p>
            </button>

            {learningMode === "existing" && (
              <div className="space-y-2">
                <label className="block text-sm">
                  Selecione sua jornada
                  <select
                    disabled={busy || chatBusy || historyBusy}
                    value={journeyId}
                    onChange={(e) => {
                      setJourneyId(e.target.value);
                      setLesson(null);
                      setMessages([]);
                      setSessionId("");
                    }}
                    className="mt-1 w-full rounded-lg bg-slate-800 p-3"
                  >
                    <option value="">Selecione uma jornada</option>
                    {journeys.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title}
                      </option>
                    ))}
                  </select>
                </label>

                {journeys.length === 0 && (
                  <p className="text-xs text-amber-300">
                    Você ainda não possui jornadas ativas.
                    Inicie uma aula independente ou crie uma jornada.
                  </p>
                )}
              </div>
            )}

            <Link
              href="/journey"
              className="block w-full rounded-xl border border-white/10 bg-slate-800 p-4"
            >

    <span className="flex items-center gap-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: "#163d35", color: "#6ee7b7" }}
      >
        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v8M8 12h8"/>
        </svg>
      </span>
      <strong className="flex-1">Criar uma nova jornada</strong>
      <span aria-hidden="true" className="text-slate-400">
        &#8250;
      </span>
    </span>
              <p className="mt-1 text-xs text-slate-300">
                Defina um objetivo e organize seu aprendizado.
              </p>
            </Link>
          </div>
          <label className="block text-sm">Assunto da aula
            <input disabled={chatBusy || busy || historyBusy} value={topic} onChange={(e) => { setTopic(e.target.value); setLesson(null); setMessages([]); setSessionId(""); }} maxLength={120} placeholder="Ex.: cumprimentos em italiano" className="mt-1 w-full rounded-lg bg-slate-800 p-3" />
          </label>
          <label className="block text-sm">Nível
            <select disabled={chatBusy || busy || historyBusy} value={level} onChange={(e) => { setLevel(e.target.value); setLesson(null); setMessages([]); setSessionId(""); }} className="mt-1 w-full rounded-lg bg-slate-800 p-3">
              <option value="iniciante">Iniciante</option><option value="intermediário">Intermediário</option><option value="avançado">Avançado</option>
            </select>
          </label>
          <label className="block text-sm">Duração
            <select disabled={chatBusy || busy || historyBusy} value={durationMinutes} onChange={(e) => { setDurationMinutes(Number(e.target.value)); setLesson(null); setMessages([]); setSessionId(""); }} className="mt-1 w-full rounded-lg bg-slate-800 p-3">
              <option value={15}>15 minutos</option><option value={20}>20 minutos</option><option value={30}>30 minutos</option><option value={45}>45 minutos</option><option value={60}>60 minutos</option>
            </select>
          </label>
          <label className="block text-sm">Agendar para (opcional)
            <input type="datetime-local" disabled={chatBusy || busy || historyBusy} value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="mt-1 w-full rounded-lg bg-slate-800 p-3" />
            <span className="mt-1 block text-xs text-slate-400">Ao salvar uma data, a aula será incluída na Agenda MYRYRA. Você pode reagendar ou remover o horário sem perder a aula. Lembretes automáticos ainda não estão disponíveis.</span>
          </label>
          <button type="button" onClick={propose} disabled={(learningMode === "existing" && !journeyId) || (!journeyId && !topic.trim()) || busy || chatBusy || historyBusy || !historyReady || historyLoading} className="w-full rounded-xl bg-violet-600 p-3 font-semibold disabled:opacity-50">
            {busy ? "Preparando..." : "Preparar minha aula"}
          </button>
        </section>
        {error && <p role="alert" className="rounded-lg border border-rose-400/50 p-3 text-sm text-rose-300">{error}</p>}
        {<section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-semibold">Minhas aulas anteriores</h2>
          {historyError && <p className="text-sm text-amber-300">{historyError}</p>}
          {historyLoading && <p className="text-sm text-slate-400">Carregando aulas...</p>}
          {!historyLoading && !historyError && sessions.length === 0 && <p className="text-sm text-slate-400">Nenhuma aula salva nesta categoria.</p>}
          {sessions.map((session) => <div key={session.id} className="flex flex-col gap-3 rounded-xl bg-slate-800 p-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0"><p className="truncate text-sm font-medium">{session.topic}</p><p className="text-xs text-slate-400">{new Date(session.created_at).toLocaleDateString("pt-BR")} · {({active:"Ativa",completed:"Concluída",cancelled:"Cancelada"} as Record<string,string>)[session.status] ?? session.status}{session.scheduled_at ? " · Agendada: " + new Date(session.scheduled_at).toLocaleString("pt-BR") : ""}</p></div>
            <div className="flex w-full flex-col gap-2 sm:w-52 sm:shrink-0">
              <label className="text-xs text-slate-300">Reagendar
                <input type="datetime-local" aria-label={"Nova data de " + session.topic} value={rescheduleInputs[session.id] ?? ""} onChange={(e) => setRescheduleInputs((current) => ({ ...current, [session.id]: e.target.value }))} disabled={historyBusy || busy || chatBusy || session.status !== "active"} className="mt-1 w-full rounded-lg bg-slate-700 p-2 text-xs" />
              </label>
              <button type="button" disabled={historyBusy || busy || chatBusy || session.status !== "active" || !rescheduleInputs[session.id]} onClick={() => void updateSchedule(session)} className="rounded-lg border border-violet-400/60 px-3 py-2 text-xs disabled:opacity-40">Salvar horário</button>
              {session.scheduled_at && <button type="button" disabled={historyBusy || busy || chatBusy || session.status !== "active"} onClick={() => void updateSchedule(session, true)} className="rounded-lg border border-slate-400/50 px-3 py-2 text-xs disabled:opacity-40">Remover agendamento (manter aula)</button>}
              <button type="button" disabled={historyBusy || busy || chatBusy || session.status !== "active"} onClick={() => void resumeSession(session)} className="rounded-lg border border-violet-400 px-3 py-2 text-sm disabled:opacity-40">Continuar aula</button>
              <button type="button" disabled={historyBusy || busy || chatBusy} onClick={() => void deleteSession(session)} className="rounded-lg border border-rose-400/50 px-3 py-2 text-xs text-rose-200 disabled:opacity-40">Excluir aula</button>
            </div>
          </div>)}
        </section>}
        {lesson && <section className="space-y-3 rounded-2xl border border-violet-400/30 p-5" aria-live="polite">
          <h2 className="text-lg font-semibold">{lesson.title}</h2>
          <p className="text-sm text-slate-300">{lesson.objective} · {lesson.durationMinutes} minutos</p>
          <ol className="list-inside list-decimal space-y-2 text-sm">{lesson.activities.map((a, i) => <li key={i}>{a}</li>)}</ol>
          <p className="text-sm text-violet-200">{lesson.assessment}</p>
          <p className="text-xs text-slate-400">A conversa é interativa. Para agendar a aula, utilize os controles de data e horário acima.</p>
        </section>}
        {lesson && <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-semibold">Conversar com a MIKA Professora</h2>
          <p className="text-xs text-slate-400">{sessionId ? "Histórico associado à sua conta. A gravação de cada resposta será confirmada pelo servidor." : "Conversa indisponível até que seja possível salvar o histórico da aula."}</p>
          {saveWarning && <div className="space-y-2 rounded-lg border border-amber-500/50 p-3 text-sm text-amber-200" role="alert">
            <p>{saveWarning} Novas mensagens ficam bloqueadas até você reabrir a aula pelo histórico.</p>
            <button type="button" className="rounded-lg border border-amber-400/60 px-3 py-2 font-semibold" onClick={async () => {
              const lastReply = [...messages].reverse().find((m) => m.role === "assistant")?.content;
              if (!lastReply) return;
              try { await navigator.clipboard.writeText(lastReply); setCopyFeedback("Resposta copiada."); }
              catch { setCopyFeedback("Não foi possível copiar automaticamente. Selecione o texto da resposta para copiar."); }
            }}>Copiar resposta da MIKA</button>
            {copyFeedback && <p role="status">{copyFeedback}</p>}
          </div>}
          <div className="max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
            {messages.map((m, i) => <div key={i} className={m.role === "user" ? "rounded-xl bg-violet-800/50 p-3 text-sm" : "rounded-xl bg-slate-800 p-3 text-sm whitespace-pre-wrap"}>
              <strong>{m.role === "user" ? "Você" : "MIKA"}</strong><p className="mt-1">{m.content}</p>
            </div>)}
          </div>

{messages.length === 0 && !chatBusy && (
  <div className="space-y-4">
    <div className="rounded-2xl border border-violet-400/20 bg-violet-500/10 p-4">
      <p className="font-semibold text-violet-200">
        Olá! Sou a MIKA, sua professora particular.
      </p>
      <p className="mt-2 text-sm text-slate-300">
        Vamos aprender no seu ritmo? Escolha como deseja estudar hoje.
      </p>
    </div>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {[
        {
          icon: "📚",
          title: "Aprender o assunto",
          description: "Explicação passo a passo",
          prompt: "Explique o assunto desta aula de forma didática, com exemplos."
        },
        {
          icon: "✏️",
          title: "Praticar exercícios",
          description: "Aprenda colocando em prática",
          prompt: "Prepare um exercício interativo sobre o assunto desta aula."
        },
        {
          icon: "🎯",
          title: "Testar conhecimentos",
          description: "Descubra seu nível",
          prompt: "Faça uma pergunta por vez para avaliar meus conhecimentos."
        },
        {
          icon: "💡",
          title: "Tirar minhas dúvidas",
          description: "Receba orientação personalizada",
          prompt: "Ajude-me a identificar minhas principais dúvidas sobre esta aula."
        }
      ].map((option) => (
        <button
          key={option.title}
          type="button"
          disabled={chatBusy || historyOutOfSync}
          onClick={() => void sendMessage(option.prompt)}
          className="flex items-start gap-3 rounded-xl border border-violet-400/25 bg-slate-900/60 p-4 text-left transition hover:border-violet-400 hover:bg-violet-500/10 disabled:opacity-40"
        >
          <span className="text-xl" aria-hidden="true">
            {option.icon}
          </span>
          <span>
            <span className="block text-sm font-semibold">
              {option.title}
            </span>
            <span className="mt-1 block text-xs text-slate-400">
              {option.description}
            </span>
          </span>
        </button>
      ))}
    </div>
  </div>
)}


{chatBusy && (
  <div role="status" className="flex items-center gap-3 rounded-xl border border-violet-400/30 bg-violet-950/40 p-4">
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
    <div>
      <p className="font-semibold text-violet-200">
        MIKA está preparando sua resposta...
      </p>
      <p className="text-xs text-slate-400">
        Aguarde um momento.
      </p>
    </div>
  </div>
)}
{error && (
  <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/30 p-3 text-sm text-rose-200">
    {error}
  </p>
)}
{messages.length > 0 && !chatBusy && (<form onSubmit={(e) => { e.preventDefault(); void sendMessage(); }} className="space-y-2">
            <label htmlFor="mika-lesson-answer" className="block text-sm">Sua resposta ou pergunta</label>
            <textarea id="mika-lesson-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} rows={3} className="w-full rounded-lg bg-slate-800 p-3" placeholder="Peça uma explicação ou responda ao exercício..." />
            <button type="submit" disabled={!answer.trim() || chatBusy || !sessionId || historyOutOfSync} className="w-full rounded-xl bg-violet-600 p-3 font-semibold disabled:opacity-50">{chatBusy ? "MIKA está respondendo..." : "Enviar para a MIKA"}</button>
          </form>)}
        </section>}
      </div>
    </main>
  );
}
