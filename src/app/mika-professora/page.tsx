"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import UniverseNav from "@/components/universe-nav";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import SpeakPractice from "@/components/speak-practice";
import PlanetTabs, { TabPanel, type PlanetTab } from "@/components/planet-tabs";
import { Shelf, ShelfCard } from "@/components/shelf";
import LessonSeries from "./lesson-series";
import { parseSeriesRequest, levelFrom, type Frequency, type Level } from "@/lib/learning/series";
import { detectLanguage } from "@/lib/learning/speech";

type Session = { id: string; journey_id: string | null; topic: string; level: string; status: string; created_at: string; duration_minutes?: number; scheduled_at?: string | null };
type Message = { role: "user" | "assistant"; content: string };
type Journey = { id: string; title: string; status: string };
type Review = { id: string; stage: number; dueAt: string; sessionId: string; topic: string; level: string; journeyId: string | null; durationMinutes: number | null };
const REVIEW_DAYS: Record<number, number> = { 1: 1, 2: 3, 3: 7 };
type Subject = { topic: string; mastery: number; lessons: number; reviewsDone: number; suggestedLevel: string; nextStep: string };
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
  const [series, setSeries] = useState<null | { from?: Level; to?: Level; frequency?: Frequency }>(null);
  const [seriesDone, setSeriesDone] = useState("");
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
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activeReview, setActiveReview] = useState<Review | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const tabs = useMemo<PlanetTab[]>(() => [
    { id: "aula", label: "Nova aula", icon: "✎", anchors: ["lesson-topic", "mika-lesson-chat"] },
    ...(reviews.length > 0 ? [{ id: "revisoes", label: `Revisões (${reviews.length})`, icon: "🔁" }] : []),
    { id: "historico", label: "Progresso e aulas", icon: "📈", anchors: ["progress-title"] },
  ], [reviews.length]);
  // Progress per subject (lessons + spaced reviews), refreshed when the lesson list changes.
  useEffect(() => {
    let alive = true;
    fetch("/api/mika/lessons/progress", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && Array.isArray(j?.subjects)) setSubjects(j.subjects); }).catch(() => undefined);
    return () => { alive = false; };
  }, [sessions.length, reviews.length]);
  // "Uma MIKA só": /mika-professora?topic=... arrives with the subject filled in.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("topic");
    if (t) queueMicrotask(() => setTopic(t.slice(0, 120)));
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/journeys", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Não foi possível carregar suas jornadas.");
        setJourneys((json.journeys ?? []).filter((j: Journey) => j.status === "active"));
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Falha ao carregar jornadas."); });
    fetch("/api/mika/lessons/reviews", { cache: "no-store", signal: controller.signal })
      .then(async (r) => { const json = await r.json(); if (r.ok) setReviews(json.reviews ?? []); })
      .catch(() => { /* Reviews are optional; the page works without them. */ });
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

  /** On the phone, lessons open in the "Nova aula" tab. */
  function goLesson() {
    if (window.location.hash === "#aula") return;
    window.history.replaceState(window.history.state, "", "#aula");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  async function resumeSession(session: Session) {
    goLesson();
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

  async function startReview(review: Review) {
    goLesson();
    if (historyBusy || chatBusy || busy) return;
    setHistoryBusy(true); setChatBusy(true); setError(""); setSaveWarning(""); setHistoryOutOfSync(false);
    try {
      const history = await fetch("/api/mika/lessons/messages?sessionId=" + encodeURIComponent(review.sessionId), { cache: "no-store" });
      const historyJson = await history.json();
      if (!history.ok) throw new Error(historyJson.error || "Não foi possível abrir a aula para revisar.");
      const prior: Message[] = (historyJson.messages ?? []).map((m: Message) => ({ role: m.role, content: m.content }));
      setTopic(review.topic); setLevel(review.level); setSessionId(review.sessionId); setJourneyId(review.journeyId ?? ""); setActiveReview(review);
      setLesson({ title: "Revisão: " + review.topic, objective: "Lembrar o que você estudou (" + REVIEW_DAYS[review.stage] + " dia(s) depois)", durationMinutes: 5, activities: [], assessment: "Responda às perguntas da MIKA sem consultar o material." });
      setMessages(prior);
      const prompt = "Modo revisão: faça 3 perguntas curtas, uma por vez, para eu lembrar o que estudamos sobre este assunto. Comece agora pela primeira pergunta, sem explicar a matéria antes. Depois que eu responder as 3, diga se estou pronto ou se vale revisar de novo.";
      const response = await fetch("/api/mika/lessons/chat", { signal: AbortSignal.timeout(45000), method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(review.journeyId ? { journeyId: review.journeyId } : {}), message: prompt, sessionId: review.sessionId }) });
      const json = await response.json();
      if (!response.ok || typeof json.reply !== "string") throw new Error(json.error || "A MIKA não conseguiu iniciar a revisão.");
      setMessages([...prior, { role: "user", content: "Quero revisar esta aula." }, { role: "assistant", content: json.reply }]);
      if (!json.saved) { setHistoryOutOfSync(true); setSaveWarning(json.warning || "Não foi possível salvar esta resposta no histórico."); }
      requestAnimationFrame(() => document.getElementById("mika-lesson-chat")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao iniciar a revisão."); setActiveReview(null); }
    finally { setHistoryBusy(false); setChatBusy(false); }
  }

  async function finishReview(retry: boolean) {
    if (!activeReview) return;
    const review = activeReview;
    try {
      const response = await fetch("/api/mika/lessons/reviews/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reviewId: review.id, retry }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Não foi possível registrar a revisão.");
      setReviews((current) => current.filter((r) => r.id !== review.id));
      setActiveReview(null);
      setCopyFeedback(retry ? "Combinado: a MIKA traz esta revisão de novo amanhã." : "Revisão concluída. Isso é memória de verdade! 💜");
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao registrar a revisão."); }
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
    setActiveReview(null); setBusy(true); setError(""); setSaveWarning(""); setHistoryOutOfSync(false); setHistoryError(""); setLesson(null); setMessages([]); setAnswer(""); setSessionId("");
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
    // "Crie aulas periódicas...": the MIKA opens the lesson-series planner instead of refusing (no AI cost).
    const ask = parseSeriesRequest(message);
    if (ask.wanted) {
      setMessages((current) => [...current, { role: "user", content: message }, { role: "assistant", content: "Combinado! Montei uma trilha de aulas para você aqui embaixo. Escolha os dias e eu coloco tudo na sua agenda, com aviso antes de cada aula. 💜" }]);
      setAnswer(""); setError("");
      setSeries({ from: ask.from ?? (levelFrom(level) ?? undefined), to: ask.to, frequency: ask.frequency });
      requestAnimationFrame(() => document.getElementById("series-title")?.scrollIntoView({ behavior: "smooth", block: "center" }));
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
  const seriesCard = series && (
    <LessonSeries
      topic={(topic.trim() || journeys.find((j) => j.id === journeyId)?.title || "").slice(0, 100)}
      from={series.from} to={series.to} frequency={series.frequency}
      durationMinutes={durationMinutes} journeyId={journeyId}
      onClose={() => setSeries(null)}
      onCreated={(created) => {
        setSessions((previous) => [...created, ...previous]);
        setSeries(null);
        setSeriesDone(`Pronto! ${created.length} aula${created.length === 1 ? "" : "s"} na sua agenda. Elas aparecem em Progresso e aulas; a MIKA avisa 15 minutos antes de cada uma.`);
      }}
    />
  );
  return (
    <main className="min-h-screen bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="ensina" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <PlanetHeader planet="ensina" mascot title={<>MIKA Professora <span className="text-violet-300">no seu ritmo.</span></>} subtitle="Aprenda qualquer assunto, com ou sem uma jornada. Agende a aula só quando quiser." />
        <PlanetTabs label="Seções do Ensina" tabs={tabs} mobileOnly>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:items-start">
        {reviews.length > 0 && <TabPanel id="revisoes" className="min-w-0 space-y-5 lg:col-start-2 lg:row-start-1">
        <section aria-labelledby="reviews-title" className="space-y-3 rounded-2xl border border-emerald-300/40 bg-emerald-500/10 p-5">
          <div>
            <h2 id="reviews-title" className="font-semibold text-emerald-100">🔁 Revisões de hoje ({reviews.length})</h2>
            <p className="mt-1 text-xs text-emerald-50/80">Lembrar alguns dias depois é o que fixa o aprendizado. Leva uns 5 minutos.</p>
          </div>
          <ul className="space-y-2">
            {reviews.map((review) => <li key={review.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.05] p-3">
              <span className="min-w-0"><span className="block truncate text-sm font-medium">{review.topic}</span><span className="text-xs text-slate-400">Revisão {review.stage} de 3 · {REVIEW_DAYS[review.stage]} dia(s) depois da aula</span></span>
              <button type="button" disabled={busy || chatBusy || historyBusy} onClick={() => void startReview(review)} className="min-h-10 shrink-0 rounded-lg bg-emerald-500 px-3 text-sm font-semibold text-emerald-950 disabled:opacity-50">Revisar</button>
            </li>)}
          </ul>
        </section>
        </TabPanel>}
        <TabPanel id="aula" className="min-w-0 space-y-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <section className="space-y-4 rounded-2xl border border-violet-400/25 bg-[#120f2a] p-5">
          <label htmlFor="lesson-topic" className="block text-lg font-semibold">O que você quer aprender hoje?</label>
          <input id="lesson-topic" disabled={chatBusy || busy || historyBusy} value={topic} onChange={(e) => { setTopic(e.target.value); setLesson(null); setMessages([]); setSessionId(""); }} maxLength={120} placeholder="Ex.: cumprimentos em italiano" className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-white placeholder:text-slate-500" />
          {journeys.length > 0 && <div className="space-y-2">
            <p className="text-xs text-slate-400">Ou aprenda algo para uma das suas jornadas:</p>
            <div className="flex flex-wrap gap-2">
              {journeys.map((j) => <button key={j.id} type="button" disabled={busy || chatBusy || historyBusy} aria-pressed={journeyId === j.id} onClick={() => { const on = journeyId !== j.id; setJourneyId(on ? j.id : ""); setLearningMode(on ? "existing" : "independent"); setLesson(null); setMessages([]); setSessionId(""); }} className={`min-h-10 max-w-full truncate rounded-full border px-3 text-sm ${journeyId === j.id ? "border-violet-400 bg-violet-500/25 text-white" : "border-white/15 bg-white/[0.05] text-slate-200 hover:border-violet-400/50"}`}>{journeyId === j.id ? "✓ " : "◇ "}{j.title}</button>)}
            </div>
            {journeyId && <p className="text-xs text-violet-200">A aula será ligada a esta jornada. Se deixar o assunto em branco, a MIKA escolhe o próximo tema do seu plano.</p>}
          </div>}
          <details className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <summary className="cursor-pointer text-sm text-slate-200">Ajustar nível, duração ou agendar <span className="text-slate-400">· {level}, {durationMinutes} min{scheduledAt ? ", agendada" : ""}</span></summary>
            <div className="mt-3 space-y-4">
          <label className="block text-sm">Nível
            <select disabled={chatBusy || busy || historyBusy} value={level} onChange={(e) => { setLevel(e.target.value); setLesson(null); setMessages([]); setSessionId(""); }} className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-white placeholder:text-slate-500">
              <option value="iniciante">Iniciante</option><option value="intermediário">Intermediário</option><option value="avançado">Avançado</option>
            </select>
          </label>
          <label className="block text-sm">Duração
            <select disabled={chatBusy || busy || historyBusy} value={durationMinutes} onChange={(e) => { setDurationMinutes(Number(e.target.value)); setLesson(null); setMessages([]); setSessionId(""); }} className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-white placeholder:text-slate-500">
              <option value={15}>15 minutos</option><option value={20}>20 minutos</option><option value={30}>30 minutos</option><option value={45}>45 minutos</option><option value={60}>60 minutos</option>
            </select>
          </label>
          <label className="block text-sm">Agendar para (opcional)
            <input type="datetime-local" disabled={chatBusy || busy || historyBusy} value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-white placeholder:text-slate-500" />
            <span className="mt-1 block text-xs text-slate-400">Ao salvar uma data, a aula será incluída na Agenda MYRYRA. Você pode reagendar ou remover o horário sem perder a aula. Lembretes automáticos ainda não estão disponíveis.</span>
          </label>
            </div>
          </details>
          <button type="button" onClick={propose} disabled={(learningMode === "existing" && !journeyId) || (!journeyId && !topic.trim()) || busy || chatBusy || historyBusy || !historyReady || historyLoading} className="w-full rounded-xl bg-violet-600 p-3 font-semibold disabled:opacity-50">
            {busy ? "Preparando..." : "Preparar minha aula"}
          </button>
          <button type="button" disabled={!topic.trim() && !journeyId} onClick={() => { setSeriesDone(""); setSeries({ from: levelFrom(level) ?? undefined }); }} className="w-full rounded-xl border border-fuchsia-300/40 p-2.5 text-sm font-semibold text-fuchsia-100 hover:bg-fuchsia-500/10 disabled:opacity-40">🗓️ Criar trilha de aulas (várias datas)</button>
          <p className="text-center text-xs text-slate-400">Quer um objetivo maior? <Link href="/journey#journey-create" className="text-violet-300 underline">Crie uma jornada</Link>.</p>
        </section>
        {!lesson && seriesCard}
        {seriesDone && <p role="status" className="rounded-xl border border-emerald-300/40 bg-emerald-500/10 p-3 text-sm text-emerald-100">{seriesDone}</p>}
        {error && <p role="alert" className="rounded-lg border border-rose-400/50 p-3 text-sm text-rose-300">{error}</p>}
        {lesson && <section className="space-y-3 rounded-2xl border border-violet-400/30 p-5" aria-live="polite">
          <h2 className="text-lg font-semibold">{lesson.title}</h2>
          <p className="text-sm text-slate-300">{lesson.objective} · {lesson.durationMinutes} minutos</p>
          <ol className="list-inside list-decimal space-y-2 text-sm">{lesson.activities.map((a, i) => <li key={i}>{a}</li>)}</ol>
          <SpeakPractice text={[lesson.objective, ...lesson.activities].join("\n")} lang={detectLanguage(topic)} />
          <p className="text-sm text-violet-200">{lesson.assessment}</p>
          <p className="text-xs text-slate-400">A conversa é interativa. Quer aulas em vários dias? Peça à MIKA uma trilha de aulas.</p>
        </section>}
        {lesson && <section id="mika-lesson-chat" className="scroll-mt-6 space-y-3 rounded-2xl border border-violet-400/25 bg-[#120f2a] p-5">
          <h2 className="font-semibold">{activeReview ? "Revisão com a MIKA" : "Conversar com a MIKA Professora"}</h2>
          {activeReview && messages.length > 2 && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-500/10 p-3">
            <span className="flex-1 text-sm text-emerald-50">Terminou as perguntas?</span>
            <button type="button" onClick={() => void finishReview(false)} className="min-h-10 rounded-lg bg-emerald-500 px-3 text-sm font-semibold text-emerald-950">✓ Concluí a revisão</button>
            <button type="button" onClick={() => void finishReview(true)} className="min-h-10 rounded-lg border border-emerald-200/40 px-3 text-sm text-emerald-50">↻ Revisar de novo amanhã</button>
          </div>}
          {!activeReview && copyFeedback && !saveWarning && <p role="status" className="text-sm text-emerald-200">{copyFeedback}</p>}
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
            {messages.map((m, i) => <div key={i} className={m.role === "user" ? "rounded-xl bg-violet-800/50 p-3 text-sm" : "rounded-xl border border-white/10 bg-white/[0.06] p-3 text-sm whitespace-pre-wrap"}>
              <strong>{m.role === "user" ? "Você" : "MIKA"}</strong><p className="mt-1">{m.content}</p>
              {m.role === "assistant" && <SpeakPractice text={m.content} lang={detectLanguage(topic)} />}
            </div>)}
          </div>
          {seriesCard}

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
          className="flex items-start gap-3 rounded-xl border border-violet-400/25 bg-white/[0.04] p-4 text-left transition hover:border-violet-400 hover:bg-violet-500/10 disabled:opacity-40"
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
            <textarea id="mika-lesson-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} rows={3} className="w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-white placeholder:text-slate-500" placeholder="Peça uma explicação ou responda ao exercício..." />
            <button type="submit" disabled={!answer.trim() || chatBusy || !sessionId || historyOutOfSync} className="w-full rounded-xl bg-violet-600 p-3 font-semibold disabled:opacity-50">{chatBusy ? "MIKA está respondendo..." : "Enviar para a MIKA"}</button>
          </form>)}
        </section>}
        </TabPanel>
        <TabPanel id="historico" className={`min-w-0 space-y-5 lg:col-start-2 ${reviews.length > 0 ? "lg:row-start-2" : "lg:row-start-1"}`}>
        {subjects.length > 0 && <section aria-labelledby="progress-title" className="rounded-2xl border border-violet-400/25 bg-[#120f2a] p-5">
          <h2 id="progress-title" className="font-semibold">📈 Seu progresso</h2>
          <p className="mt-1 text-xs text-slate-400">Aulas + revisões em 1, 3 e 7 dias = domínio do assunto.</p>
          <ul className="mt-3 space-y-3">
            {subjects.map(sub => <li key={sub.topic}>
              <button type="button" disabled={busy || chatBusy} onClick={() => { setTopic(sub.topic); setLevel(sub.suggestedLevel); setLesson(null); setMessages([]); setSessionId(""); goLesson(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="w-full text-left disabled:opacity-60">
                <span className="flex items-baseline justify-between gap-2 text-sm"><span className="truncate font-medium">{sub.topic}</span><span className="shrink-0 text-xs font-semibold text-violet-200">{sub.mastery}%</span></span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-violet-400" style={{ width: `${Math.max(4, sub.mastery)}%` }} /></span>
                <span className="mt-1 block text-[11px] text-slate-400">{sub.lessons} aula{sub.lessons === 1 ? "" : "s"} · {sub.reviewsDone} revis{sub.reviewsDone === 1 ? "ão" : "ões"} · {sub.nextStep} · próximo nível: {sub.suggestedLevel}</span>
              </button>
            </li>)}
          </ul>
        </section>}
        {historyError && <p className="text-sm text-amber-300">{historyError}</p>}
        {historyLoading && <p className="text-sm text-slate-400">Carregando aulas...</p>}
        {!historyLoading && !historyError && sessions.length === 0 && <p className="rounded-2xl border border-violet-400/25 bg-[#120f2a] p-5 text-sm text-slate-300">Nenhuma aula salva ainda. Comece em <button type="button" onClick={goLesson} className="text-violet-300 underline">Nova aula</button>.</p>}
        {sessions.length > 0 && <Shelf title={`Minhas aulas (${sessions.length})`} lgCols={1}>
          {sessions.map((session) => {
            const active = session.status === "active";
            const status = ({ active: "Ativa", completed: "Concluída", cancelled: "Cancelada" } as Record<string, string>)[session.status] ?? session.status;
            return (
              <ShelfCard key={session.id} tone={active ? "violet" : "emerald"}>
                <p className="text-[11px] uppercase tracking-wider text-violet-200">✎ {status}</p>
                <h3 className="mt-1 line-clamp-2 font-semibold">{session.topic}</h3>
                <p className="mt-1 text-xs text-slate-400">{new Date(session.created_at).toLocaleDateString("pt-BR")}{session.scheduled_at ? " · 🗓️ " + new Date(session.scheduled_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</p>
                {active && <button type="button" disabled={historyBusy || busy || chatBusy} onClick={() => void resumeSession(session)} className="mt-3 h-10 w-full rounded-xl bg-violet-600 text-sm font-semibold hover:bg-violet-500 disabled:opacity-40">Continuar aula →</button>}
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer text-slate-400">Agendar ou excluir</summary>
                  <div className="mt-2 space-y-2">
                    {active && <>
                      <input type="datetime-local" aria-label={"Nova data de " + session.topic} value={rescheduleInputs[session.id] ?? ""} onChange={(e) => setRescheduleInputs((current) => ({ ...current, [session.id]: e.target.value }))} disabled={historyBusy || busy || chatBusy} className="w-full rounded-lg border border-white/15 bg-white/[0.05] p-2 text-xs text-white" />
                      <button type="button" disabled={historyBusy || busy || chatBusy || !rescheduleInputs[session.id]} onClick={() => void updateSchedule(session)} className="w-full rounded-lg border border-violet-400/60 px-3 py-2 disabled:opacity-40">Salvar horário</button>
                      {session.scheduled_at && <button type="button" disabled={historyBusy || busy || chatBusy} onClick={() => void updateSchedule(session, true)} className="w-full rounded-lg border border-white/15 px-3 py-2 disabled:opacity-40">Remover horário (manter aula)</button>}
                    </>}
                    <button type="button" disabled={historyBusy || busy || chatBusy} onClick={() => void deleteSession(session)} className="w-full rounded-lg border border-rose-400/40 px-3 py-2 text-rose-200 disabled:opacity-40">Excluir aula</button>
                  </div>
                </details>
              </ShelfCard>
            );
          })}
        </Shelf>}
        </TabPanel>
        </div>
        </PlanetTabs>
      </div>
    </main>
  );
}
