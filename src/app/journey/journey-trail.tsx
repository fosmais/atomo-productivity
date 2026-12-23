"use client";

import { T, useT } from "@/components/i18n";import AutopilotToggle from "./autopilot-toggle";
import { detectLifeHappened } from "@/lib/journey/life-happened";
import { isStudyGoal, studyLinks } from "@/lib/journey/study-links";
import JourneyStudy from "./journey-study";
import CalendarFeedPanel from "./calendar-feed-panel";
import { educationalLessonFor } from "@/lib/journey/lesson-topics";

import { useEffect, useRef, useState } from "react";
import JourneyAchievementCard from "./journey-achievement-card";
import FirstMissionGuide from "./first-mission-guide";
import Link from "next/link";
import TaskConfirmation from "../dashboard/task-confirmation";
import MikaReviewCalendar from "./mika-review-calendar";
import JourneyAgendaPlanner from "./journey-agenda-planner";
import DreamMovementPanel from "./dream-movement-panel";
import JourneyCertificatePanel from "./journey-certificate-panel";
import JourneyPacePanel from "./journey-pace-panel";
import JourneyBuddyPanel from "./journey-buddy-panel";
import JourneyFollowingPanel from "./journey-following-panel";
import JourneyPortfolioPanel from "./journey-portfolio-panel";
import { friendlyJourneyError } from "@/lib/journey/friendly-error";

type Journey = { id: string; title: string; status: string; target_date: string | null };
type Mission = { id: string; title: string; status: string; week?: number; due_at?: string | null; completed_at?: string | null };
type MyraEntry = { amount: number; created_at: string; mission_id: string; journey_id: string };

export default function JourneyTrail() {
  const tx = useT();
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [selected, setSelected] = useState("");
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [lifeDismissed, setLifeDismissed] = useState<Record<string, boolean>>({});
  const [myraBalance, setMyraBalance] = useState<number | null>(null);
  const [myraHistory, setMyraHistory] = useState<MyraEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [celebratedMission, setCelebratedMission] = useState<string | null>(null);
  const [earnedMyra, setEarnedMyra] = useState(false);
  const [firstWin, setFirstWin] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const [showAllMissions, setShowAllMissions] = useState(false);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  const [officialExercises, setOfficialExercises] = useState<Record<string, string>>({});
  const [exerciseLoading, setExerciseLoading] = useState<string | null>(null);
  const officialExerciseRequest = useRef(0);
  const [exerciseLoadError, setExerciseLoadError] = useState<Record<string, string>>({});
  async function openOfficialLesson(mission: Mission) {
    if (openLesson === mission.id) {
      ++officialExerciseRequest.current;
      setExerciseLoading(null);
      setOpenLesson(null);
      return;
    }
    setOpenLesson(mission.id);
    if (!selected) return;
    const requestId = ++officialExerciseRequest.current;
    setExerciseLoading(mission.id);
    setExerciseLoadError(old => ({ ...old, [mission.id]: "" }));
    setOfficialExercises(old => { const next = { ...old }; delete next[mission.id]; return next; });
    try {
      const response = await fetch("/api/journeys/exercise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ journeyId: selected, missionId: mission.id }), cache: "no-store" });
      const data = await response.json();
      if (requestId !== officialExerciseRequest.current) return;
      if (!response.ok) throw new Error(data.error || "Não foi possível consultar o exercício oficial.");
      const exercise = data.assignment?.exercise;
      if (!exercise) throw new Error("Esta missão ainda não possui exercício oficial.");
      // A newly loaded official exercise must never inherit an older local grade.
      setAssessmentResults(previous => { const next = { ...previous }; delete next[mission.id]; return next; });
      setAiFeedback(previous => ({ ...previous, [mission.id]: "" }));
      setOfficialExercises(old => ({ ...old, [mission.id]: exercise }));
    } catch (error) {
      if (requestId === officialExerciseRequest.current)
        setExerciseLoadError(old => ({ ...old, [mission.id]: error instanceof Error ? error.message : "Exercício indisponível." }));
    } finally { if (requestId === officialExerciseRequest.current) setExerciseLoading(null); }
  }

  const [exerciseAnswers, setExerciseAnswers] = useState<Record<string, string>>({});
  const [showReview, setShowReview] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<Record<string, string>>({});
  const [assessmentResults, setAssessmentResults] = useState<Record<string, { score: number; passed: boolean }>>({});
  const [feedbackBusy, setFeedbackBusy] = useState<string | null>(null);
  const [proposedReview, setProposedReview] = useState<string | null>(null);
  const [reviewDueDates, setReviewDueDates] = useState<Record<string, string>>({});
  const [savedReviewTasks, setSavedReviewTasks] = useState<Record<string, boolean>>({});
  const [reviewSteps, setReviewSteps] = useState<Record<string, boolean[]>>({});
  const [reviewSaveBusy, setReviewSaveBusy] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<Record<string, string>>({});
  const [savingExercise, setSavingExercise] = useState<string | null>(null);
  const [exerciseMessage, setExerciseMessage] = useState<Record<string, string>>({});
  // Never reuse an exercise or open lesson from another selected journey.
  useEffect(() => {
    ++officialExerciseRequest.current;
    setOpenLesson(null);
    setOfficialExercises({});
    setExerciseLoadError({});
    setExerciseLoading(null);
  }, [selected]);

  const [replan, setReplan] = useState<{ previewOnly: boolean; revision: string; preserved: { completed: { id: string; title: string }[]; existingMissionCount: number }; proposed: { title: string; week: number }[]; planning?: { targetDate: string | null; originalTargetDate: string | null; deadlineNeedsReview: boolean; remainingMissions: number } } | null>(null);
  async function readJourneyJson(response: Response, context: string) {
    const type = response.headers.get("content-type") ?? "";
    if (!type.toLowerCase().includes("application/json")) {
      throw new Error(context + ": o servidor retornou uma página em vez dos dados esperados. Tente novamente; se persistir, informe ao suporte.");
    }
    const data: unknown = await response.json().catch(() => {
      throw new Error(context + ": resposta inválida do servidor.");
    });
    if (!response.ok) {
      const detail = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : "";
      throw new Error(friendlyJourneyError(context, detail, response.status));
    }
    return data as Record<string, unknown>;
  }
  // Reload when a journey comes back from (or goes to) the Lixeira.
  const [listVersion, setListVersion] = useState(0);
  useEffect(() => {
    const bump = () => setListVersion(v => v + 1);
    window.addEventListener("myryra:journeys-changed", bump);
    return () => window.removeEventListener("myryra:journeys-changed", bump);
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/journeys", { cache: "no-store" }).then(async r => {
      return readJourneyJson(r, "Não foi possível carregar suas jornadas");
    }).then(data => {
      if (!alive) return;
      const items = Array.isArray(data.journeys) ? data.journeys as Journey[] : [];
      setJourneys(items);
      if (items.length) {
        const requestedId = new URLSearchParams(window.location.search).get("journey");
        const matching = items.find((item) => item.id === requestedId);
        setSelected(current => items.some(item => item.id === current) ? current : (matching?.id ?? items[0].id));
      }
    }).catch(e => { if (alive) setError(e instanceof Error ? e.message : "Falha ao carregar."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [listVersion]);
  useEffect(() => {
    const onCreated = (event: Event) => {
      const journeyId = (event as CustomEvent<{ journeyId?: string }>).detail?.journeyId;
      if (!journeyId) return;
      void fetch("/api/journeys", { cache: "no-store" })
        .then(response => readJourneyJson(response, "Não foi possível atualizar suas jornadas"))
        .then(data => {
          if (!Array.isArray(data.journeys)) throw new Error("Lista de jornadas inválida.");
          setJourneys(data.journeys as Journey[]);
          setSelected(journeyId);
          setShowAllMissions(false);
          setError("");
          // The guided first mission (roteiro 3/7) is the first thing to see after creating a journey.
          requestAnimationFrame(() => (document.getElementById("first-mission") ?? document.getElementById("journey-map"))?.scrollIntoView({ behavior: "smooth", block: "start" }));
        })
        .catch(error => setError(error instanceof Error ? error.message : "Atualize a página para visualizar a nova jornada."));
    };
    window.addEventListener("myryra:journey-created", onCreated);
    return () => window.removeEventListener("myryra:journey-created", onCreated);
  }, []);
  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setLoading(true);
    setError("");
    setMissions([]);
    fetch("/api/journeys/" + encodeURIComponent(selected), { cache: "no-store" })
      .then(r => readJourneyJson(r, "Não foi possível carregar as missões"))
      .then(data => {
        if (!alive) return;
        if (!Array.isArray(data.missions)) throw new Error("O servidor não retornou uma lista de missões válida.");
        setMissions(data.missions as Mission[]);
        setLoadedAt(Date.now());
        if (!data.missions.length) setError("Esta jornada ainda não tem missões. Crie ou replaneje a trilha para começar.");
      })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : "Falha ao carregar."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [selected]);
  async function refreshMyra() {
    try {
      const response = await fetch("/api/journeys/myra", { cache: "no-store" });
      if (!response.ok) return;
      const payload = await response.json();
      if (typeof payload.balance === "number") setMyraBalance(payload.balance);
      if (Array.isArray(payload.recent)) setMyraHistory(payload.recent);
    } catch { /* Balance can be retried after a mission. */ }
  }
  useEffect(() => {
    const loadBalance = async () => {
      try {
        const response = await fetch("/api/journeys/myra", { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        if (typeof payload.balance === "number") setMyraBalance(payload.balance);
        if (Array.isArray(payload.recent)) setMyraHistory(payload.recent);
      } catch { /* Balance remains unavailable until retry. */ }
    };
    void loadBalance();
  }, []);
  async function changeGoal(archive: boolean) {
    if (!selected || busy) return;
    if (archive && !window.confirm("Mover esta meta para a lixeira? O histórico, as provas e as MYRAs ficam guardados, e você pode restaurar quando quiser.")) return;
    setBusy("goal"); setError("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(selected), {
        method: archive ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        ...(!archive ? { body: JSON.stringify({ title: goalTitle, targetDate: goalDate || null }) } : {}),
      });
      const payload = await readJourneyJson(response, "Não foi possível alterar a meta");
      if (archive) {
        const remaining = journeys.filter(j => j.id !== selected);
        setJourneys(remaining); setSelected(remaining[0]?.id ?? ""); setMissions([]);
        window.dispatchEvent(new Event("myryra:journeys-changed"));
      } else {
        setJourneys(old => old.map(j => j.id === selected ? { ...j, ...(payload.journey as Partial<Journey>) } : j));
      }
      setEditing(false); setReplan(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao alterar a meta."); }
    finally { setBusy(""); }
  }
  async function previewReplan() {
    if (!selected || busy) return;
    setBusy("replan"); setError("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(selected) + "/replan-preview", { method: "POST", cache: "no-store" });
      const payload = await readJourneyJson(response, "Não foi possível preparar a prévia");
      setReplan(payload as NonNullable<typeof replan>);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao preparar a prévia."); }
    finally { setBusy(""); }
  }
  async function applyReplan() {
    if (!selected || busy || !replan || !replan.revision || replan.planning?.deadlineNeedsReview) return;
    if (!window.confirm("Confirmar o novo caminho? Missões concluídas e missões vinculadas serão preservadas. Missões pendentes sem vínculos serão substituídas.")) return;
    setBusy("apply-replan"); setError("");
    try {
      const response = await fetch("/api/journeys/" + encodeURIComponent(selected) + "/replan-apply", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: replan.revision }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Não foi possível confirmar o novo caminho.");
      const refreshed = await fetch("/api/journeys/" + encodeURIComponent(selected), { cache: "no-store" });
      if (!refreshed.ok) throw new Error("Novo caminho salvo. Atualize a página para ver suas missões.");
      const data = await refreshed.json();
      setMissions(Array.isArray(data.missions) ? data.missions : []);
      setLoadedAt(Date.now());
      setReplan(null); setShowAllMissions(false);
      void refreshMyra();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao confirmar o replanejamento."); }
    finally { setBusy(""); }
  }
  useEffect(() => {
    if (!selected) return;
    setExerciseAnswers({});
    setAiFeedback({});
    setAssessmentResults({});
    setExerciseMessage({});
    let active = true;
    fetch("/api/journeys/learning?journeyId=" + encodeURIComponent(selected), { cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error("Histórico indisponível."); return response.json(); })
      .then(payload => {
        if (!active || !Array.isArray(payload.entries)) return;
        const answers: Record<string, string> = {};
        const feedback: Record<string, string> = {};
        const results: Record<string, { score: number; passed: boolean }> = {};
        for (const entry of payload.entries) {
          if (typeof entry.mission_id !== "string") continue;
          if (typeof entry.answer === "string") answers[entry.mission_id] = entry.answer;
          if (typeof entry.feedback === "string") feedback[entry.mission_id] = entry.feedback;
          if (Number.isInteger(entry.assessment_score) && typeof entry.assessment_passed === "boolean")
            results[entry.mission_id] = { score: entry.assessment_score, passed: entry.assessment_passed };
        }
        setExerciseAnswers(answers);
        setAiFeedback(feedback);
        setAssessmentResults(results);
      }).catch(() => { if (active) setExerciseMessage({ history: "Não foi possível carregar o histórico desta jornada." }); });
    return () => { active = false; };
  }, [selected]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setReviewSteps({});
    setReviewStatus({});
    fetch("/api/journeys/review-steps?journeyId=" + encodeURIComponent(selected), { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("O progresso da revisão não pôde ser carregado.");
        return response.json();
      }).then(payload => {
        if (!active || !Array.isArray(payload.entries)) return;
        const restored: Record<string, boolean[]> = {};
        for (const entry of payload.entries) {
          if (typeof entry.mission_id === "string" && Array.isArray(entry.steps) &&
              entry.steps.length === 3 && entry.steps.every((step: unknown) => typeof step === "boolean"))
            restored[entry.mission_id] = entry.steps;
        }
        setReviewSteps(restored);
      }).catch(() => {
        if (active) setReviewStatus({ history: "Progresso não carregado. Suas novas marcações ainda não foram salvas." });
      });
    return () => { active = false; };
  }, [selected]);
  async function saveReviewSteps(missionId: string) {
    if (!selected || reviewSaveBusy) return;
    const journeyId = selected;
    const steps = reviewSteps[missionId] ?? [false, false, false];
    setReviewSaveBusy(missionId);
    setReviewStatus(old => ({ ...old, [missionId]: "Salvando revisão..." }));
    try {
      const response = await fetch("/api/journeys/review-steps", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ journeyId, missionId, steps }),
      });
      if (!response.ok) throw new Error("Não foi possível salvar. Tente novamente.");
      setReviewStatus(old => ({ ...old, [missionId]: "Etapas salvas na sua jornada." }));
    } catch {
      setReviewStatus(old => ({ ...old, [missionId]: "Falha ao salvar. Suas marcações permanecem nesta sessão." }));
    } finally { setReviewSaveBusy(null); }
  }
  async function saveExercise(mission: Mission) {
    if (!selected || savingExercise) return;
    setSavingExercise(mission.id);
    try {
      const response = await fetch("/api/journeys/learning", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ journeyId: selected, missionId: mission.id, answer: exerciseAnswers[mission.id] ?? "" }),
      });
      if (!response.ok) throw new Error("Não foi possível salvar.");
      setExerciseMessage(old => ({ ...old, [mission.id]: "Resposta salva na sua jornada." }));
    } catch { setExerciseMessage(old => ({ ...old, [mission.id]: "Não foi possível salvar. Tente novamente." })); }
    finally { setSavingExercise(null); }
  }
  async function evaluateExercise(mission: Mission) {
    const answer = (exerciseAnswers[mission.id] ?? "").trim();
    if (!selected || answer.length < 30 || feedbackBusy) return;
    const exercise = officialExercises[mission.id];
    if (!exercise) return;
    setFeedbackBusy(mission.id);
    setAiFeedback(old => ({ ...old, [mission.id]: "" }));
    setAssessmentResults(old => { const next = { ...old }; delete next[mission.id]; return next; });
    try {
      // Persist the exact submitted answer before requesting the tutor review.
      // This keeps the saved draft and generated feedback in sync.
      const saveResponse = await fetch("/api/journeys/learning", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ journeyId: selected, missionId: mission.id, answer }),
      });
      if (!saveResponse.ok) {
        const savePayload = await saveResponse.json().catch(() => ({}));
        throw new Error(savePayload.error || "Não foi possível salvar a resposta antes da avaliação.");
      }
      const response = await fetch("/api/journeys/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ journeyId: selected, missionId: mission.id, answer, exercise }) });
      const payload = await response.json();
      if (response.status === 409) {
        // An exercise may have been reassigned while the learner was answering.
        // Clear the obsolete prompt and require a fresh official assignment.
        ++officialExerciseRequest.current;
        setOfficialExercises(old => { const next = { ...old }; delete next[mission.id]; return next; });
        setAssessmentResults(old => { const next = { ...old }; delete next[mission.id]; return next; });
        setAiFeedback(old => ({ ...old, [mission.id]: "" }));
        throw new Error("A avaliação não pôde ser concluída. Feche e reabra a aula para carregar o exercício oficial atualizado. Sua resposta permanece salva.");
      }
      if (!response.ok) throw new Error(payload.error || "Não foi possível avaliar.");
      const feedback = typeof payload.feedback === "string" ? payload.feedback.trim() : "";
      if (!feedback) throw new Error("A avaliação veio vazia. Tente novamente.");
      // Only a persisted review may unlock the client-side completion guidance.
      // Keep unsaved feedback visible, but do not treat it as proof of assessment.
      setAiFeedback(old => ({ ...old, [mission.id]: payload.saved === true ? feedback : "" }));
      if (payload.saved === true && Number.isInteger(payload.score) && typeof payload.passed === "boolean")
        setAssessmentResults(old => ({ ...old, [mission.id]: { score: payload.score, passed: payload.passed } }));
      setExerciseMessage(old => ({ ...old, [mission.id]: payload.saved === true ? `Avaliação salva: ${payload.score}/100 — ${payload.passed ? "aprovado! Você pode concluir a aula." : "revise o feedback e tente novamente (mínimo 70)."}` : "A MIKA respondeu, mas a avaliação não foi salva. Solicite novamente antes de concluir a aula." }));
    } catch (cause) { setExerciseMessage(old => ({ ...old, [mission.id]: cause instanceof Error ? cause.message : "Falha na avaliação." })); }
    finally { setFeedbackBusy(null); }
  }
  async function complete(mission: Mission) {
    if (busy) return;
    if (mission.status !== "completed" && educationalLessonFor(mission.title) && (!aiFeedback[mission.id]?.trim() || assessmentResults[mission.id]?.passed !== true)) {
      if (openLesson !== mission.id) void openOfficialLesson(mission);
      setError("Para concluir esta aula, abra o treinamento, responda ao exercício e peça a avaliação da MIKA. A avaliação deve ser salva e alcançar pelo menos 70 pontos.");
      return;
    }
    setBusy(mission.id);
    setError("");
    try {
      // Confirm a new ledger credit instead of assuming that completing a mission earns MYRAs.
      let balanceBefore: number | null = null;
      if (mission.status !== "completed") {
        try {
          const beforeResponse = await fetch("/api/journeys/myra", { cache: "no-store" });
          if (beforeResponse.ok) {
            const before = await beforeResponse.json();
            if (typeof before.balance === "number") balanceBefore = before.balance;
          }
        } catch { /* Mission updates remain available when rewards cannot be verified. */ }
      }
      const r = await fetch("/api/journeys/" + encodeURIComponent(selected) + "/missions/" + encodeURIComponent(mission.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: mission.status === "completed" ? "pending" : "completed" })
      });
      const data = await readJourneyJson(r, "Não foi possível atualizar a missão");
      const updatedMission = data.mission;
      if (!updatedMission || typeof updatedMission !== "object" || !("status" in updatedMission) ||
          (updatedMission.status !== "completed" && updatedMission.status !== "pending")) {
        throw new Error("O servidor não confirmou o novo status da missão. Atualize a jornada antes de tentar novamente.");
      }
      const updatedStatus = updatedMission.status;
      setMissions(old => old.map(m => m.id === mission.id ? { ...m, status: updatedStatus } : m));
      setEarnedMyra(false);
      if (updatedStatus === "completed") {
        setFirstWin(missions.every(m => m.status !== "completed"));
        setCelebratedMission(mission.id);
        window.dispatchEvent(new CustomEvent("myryra:celebrate", { detail: "mission" }));
        try {
          const afterResponse = await fetch("/api/journeys/myra", { cache: "no-store" });
          if (afterResponse.ok) {
            const after = await afterResponse.json();
            if (typeof after.balance === "number") {
              setMyraBalance(after.balance);
              if (Array.isArray(after.recent)) setMyraHistory(after.recent);
              if (balanceBefore !== null && after.balance === balanceBefore + 10 &&
                Array.isArray(after.recent) && after.recent.some((entry: MyraEntry) => entry.mission_id === mission.id)) {
                setEarnedMyra(true);
              }
            }
          }
        } catch { /* Never show unverified reward credits. */ }
      } else {
        setCelebratedMission(null);
        void refreshMyra();
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao atualizar."); }
    finally { setBusy(""); }
  }
  const done = missions.filter(m => m.status === "completed").length;
  const percent = missions.length ? Math.round(done / missions.length * 100) : 0;
  const current = journeys.find(j => j.id === selected);
  const finished = missions.length > 0 && done === missions.length;
  const firstPending = missions.findIndex(m => m.status !== "completed");
  const life = loadedAt ? detectLifeHappened(missions, loadedAt) : { show: false, overdue: 0, daysAway: null };
  const focusIndex = firstPending === -1 ? Math.max(0, missions.length - 1) : firstPending;
  const windowStart = showAllMissions ? 0 : focusIndex;
  const windowEnd = showAllMissions ? missions.length : Math.min(missions.length, focusIndex + 3);
  const visibleMissions = missions.slice(windowStart, windowEnd);
  const chapterSize = 8;
  const goalWords = (current?.title ?? "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
  const chapterNames = /intercambio|estudar no exterior|estudar fora/.test(goalWords)
    ? ["🎓 Escolher o programa", "📋 Documentos e orçamento", "✈️ Preparar a viagem", "🌍 Começar os estudos"]
    : /viagem|viajar|ferias|turismo|visitar|roteiro|passagens/.test(goalWords)
      ? ["🗺️ Escolher o destino", "💰 Planejar os custos", "🧳 Organizar a viagem", "✈️ Preparar o embarque"]
      : /italian|ingles|espanhol|frances|idioma|lingua/.test(goalWords)
        ? ["📚 Construir a base", "🗣️ Praticar o idioma", "🎧 Ganhar fluência", "🏅 Demonstrar evolução"]
        : /corr|caminh|maraton|quilometr/.test(goalWords)
          ? ["👟 Começar com segurança", "🏃 Criar consistência", "📈 Evoluir o ritmo", "🏅 Celebrar a distância"]
          : /economiz|poup|junt|guardar dinheiro|reserva financeira/.test(goalWords)
            ? ["💰 Organizar as contas", "📊 Planejar os aportes", "🌱 Construir a reserva", "🎯 Revisar o objetivo"]
            : ["🌱 Descoberta", "🧭 Preparação", "🚀 Em movimento", "✨ Rumo à conquista"];
  const chapterCount = Math.ceil(missions.length / chapterSize);
  const chapterFor = (index: number) => Math.floor(index / chapterSize);
  const chapterName = (chapter: number) => chapterNames[Math.min(3, Math.floor(chapter * 4 / Math.max(1, chapterCount)))];
  async function shareVictory() {
    if (!current || !finished) return;
    const message = "🏆 Concluí minha jornada " + current.title + " na MYRYRA! " + done + " missões realizadas. ✨";
    try {
      if (navigator.share) {
        await navigator.share({ title: "Minha conquista MYRYRA", text: message, url: "https://myryra.com/journey" });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(message + " https://myryra.com/journey");
        setError("Mensagem de conquista copiada para compartilhar.");
      } else {
        setError("Compartilhamento não disponível neste navegador.");
      }
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setError("Não foi possível compartilhar. Tente novamente.");
    }
  }
  return (
    <section id="journey-map" aria-label={tx("Mapa da minha jornada")} className="overflow-hidden rounded-3xl border border-violet-400/30 bg-gradient-to-b from-violet-950/80 via-slate-900 to-slate-950 p-4 sm:p-8">
      <div className="flex justify-end">
        <div className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200" title={tx("Moedas virtuais de conquistas, sem valor monetário")}>◈ {myraBalance === null ? "MYRA · Carregando" : myraBalance + " MYRAs"}</div>
      </div>
      {journeys.length > 1 && <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={tx("Suas jornadas")}>
        {journeys.map(j => <button type="button" key={j.id} aria-pressed={selected === j.id} onClick={() => { setSelected(j.id); setReplan(null); setEditing(false); setShowAllMissions(false); }} className={`min-h-10 max-w-[70%] shrink-0 truncate rounded-full border px-4 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-violet-300 ${selected === j.id ? "border-violet-400 bg-violet-500/25 text-white" : "border-white/10 bg-white/5 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}>{j.title}</button>)}
      </div>}
      {current && <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><p className="text-xs uppercase tracking-widest text-violet-300"><T>{"Sua jornada"}</T></p>
          <h3 className="mt-1 text-xl font-bold sm:text-2xl">✧ {current.title}</h3></div>
          <button type="button" disabled={!!busy} aria-expanded={editing} onClick={() => { setGoalTitle(current.title); setGoalDate(current.target_date ?? ""); setEditing(v => !v); }} className="shrink-0 rounded-lg border border-violet-300/30 px-3 py-1.5 text-xs font-semibold text-violet-100"><T>{"✎ Editar"}</T></button>
        </div>
        <p className="mt-1 text-sm text-slate-300">{current.target_date ? "Meta: " + current.target_date.slice(0, 10).split("-").reverse().join("/") : "Uma conquista de cada vez"}</p>
        <div className="mt-4 rounded-xl border border-violet-400/20 bg-slate-950/40 p-3" aria-label={tx("Progresso desta jornada")}>
          <div className="flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-violet-100"><T>{"Seu progresso"}</T></span><span className="font-bold text-white">{loading ? "Carregando..." : percent + "%"}</span></div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={tx("Missões concluídas")} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all" style={{ width: percent + "%" }} /></div>
          <p className="mt-2 text-[11px] text-slate-300">{done} de {missions.length} missões concluídas{finished ? " · Jornada conquistada!" : ""}</p>
        </div>
        <JourneyStudy journeyId={current.id} journeyTitle={current.title} />
        {editing && <div className="mt-3 space-y-3 rounded-xl border border-violet-300/20 bg-slate-950/70 p-3">
          <label className="block text-xs text-slate-200"><T>{"Nome da meta"}</T><input value={goalTitle} maxLength={120} onChange={e => setGoalTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-white/20 bg-slate-900 p-2 text-sm text-white" /></label>
          <label className="block text-xs text-slate-200"><T>{"Data-alvo (opcional)"}</T><input type="date" value={goalDate} onChange={e => setGoalDate(e.target.value)} className="mt-1 w-full rounded-lg border border-white/20 bg-slate-900 p-2 text-sm text-white" /></label>
          <p className="text-xs text-slate-400"><T>{"Alterar o nome ou a data não modifica as missões existentes. Para isso, use o replanejamento."}</T></p>
          <div className="flex gap-2"><button type="button" disabled={!!busy || !goalTitle.trim()} onClick={() => void changeGoal(false)} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><T>{"Salvar alterações"}</T></button><button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-white"><T>{"Cancelar"}</T></button><button type="button" disabled={!!busy} onClick={() => void changeGoal(true)} className="ml-auto rounded-lg border border-rose-300/40 px-3 py-2 text-xs font-semibold text-rose-200"><T>{"Excluir meta"}</T></button></div>
        </div>}
      </div>}
      {current && current.status === "active" && !loading && missions.length > 0 && done === 0 && firstPending === 0 && (
        <FirstMissionGuide key={missions[0].id} journeyTitle={current.title} mission={missions[0]} isLesson={!!educationalLessonFor(missions[0].title)} busy={!!busy}
          onOpenLesson={() => { if (openLesson !== missions[0].id) void openOfficialLesson(missions[0]); }} onComplete={() => void complete(missions[0])} />
      )}
      {current && life.show && !lifeDismissed[current.id] && !replan && <div role="status" className="mt-4 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4">
        <p className="text-base font-bold text-amber-50"><T>{"💜 A vida aconteceu? Tudo bem."}</T></p>
        <p className="mt-1 text-sm text-amber-50/90">{life.daysAway !== null && life.daysAway >= 4 ? `Faz ${life.daysAway} dias desde sua última missão` : "Algumas missões ficaram para trás"}{life.overdue > 0 ? ` e ${life.overdue} estão atrasadas` : ""}. A MIKA pode reorganizar o caminho a partir de hoje, sem apagar nada do que você já conquistou.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!!busy} onClick={() => { void previewReplan(); const tools = document.getElementById("journey-tools"); if (tools instanceof HTMLDetailsElement) tools.open = true; document.getElementById("journey-replan")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="min-h-11 rounded-xl bg-amber-400 px-4 text-sm font-semibold text-amber-950 hover:bg-amber-300 disabled:opacity-50"><T>{busy === "replan" ? "Reorganizando..." : "Reorganizar com a MIKA"}</T></button>
          <button type="button" onClick={() => setLifeDismissed(d => ({ ...d, [current.id]: true }))} className="min-h-11 rounded-xl border border-amber-200/40 px-4 text-sm text-amber-50 hover:bg-amber-400/10"><T>{"Vou seguir do meu jeito"}</T></button>
        </div>
      </div>}
      {celebratedMission && !finished && <div role="status" className="mt-5 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-violet-900/90 to-fuchsia-900/80 p-4 text-center shadow-[0_0_35px_rgba(232,121,249,0.2)]"><div aria-hidden="true" className="relative mx-auto flex h-20 w-28 items-center justify-center"><span className="absolute left-0 top-2 text-2xl motion-safe:animate-bounce">✨</span><span className="text-5xl motion-safe:animate-bounce">🪙</span><span className="absolute right-0 top-0 text-2xl motion-safe:animate-pulse">⭐</span><span className="absolute bottom-0 right-3 text-xl motion-safe:animate-bounce">✨</span></div><p className="mt-2 text-lg font-bold text-amber-200"><T>{"Missão conquistada!"}</T></p>{earnedMyra && <p className="mt-2 text-2xl font-black text-amber-300 motion-safe:animate-pulse"><T>{"+10 MYRAs 🪙"}</T></p>}<p className="mt-1 text-sm text-violet-100"><T>{"A MIKA está celebrando seu progresso. Continue avançando pelo mapa!"}</T></p>{(() => { const upNext = missions.find(m => m.status !== "completed"); return upNext ? <p className="mx-auto mt-3 max-w-sm rounded-xl border border-violet-300/30 bg-white/5 p-3 text-sm text-violet-50"><span className="block text-[11px] font-bold uppercase tracking-widest text-violet-200"><T>{"Passo de hoje dado · Amanhã"}</T></span>{upNext.title.replace(/^(Semana|Mês) \d+:\s*/, "")}</p> : null; })()}{firstWin && <div className="mx-auto mt-3 max-w-sm rounded-xl border border-emerald-300/40 bg-emerald-500/10 p-3 text-left"><p className="text-sm font-bold text-emerald-100"><T>{"🎉 Sua primeira vitória! O sonho já começou."}</T></p><p className="mt-1 text-xs text-emerald-50/90"><T>{"Ative os avisos para a MIKA lembrar você do próximo passo no melhor horário."}</T></p><Link href="/hoje#avisos" className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"><T>{"🔔 Ativar avisos"}</T></Link></div>}<button type="button" onClick={() => setCelebratedMission(null)} className="mt-3 rounded-xl border border-white/30 px-4 py-2 text-xs font-semibold text-white"><T>{"Continuar minha aventura"}</T></button></div>}
      {current && finished && !loading && (
        <div role="status" aria-label={tx("Jornada concluída")} className="relative mt-6 overflow-hidden rounded-3xl border border-amber-300/50 bg-gradient-to-br from-amber-500/25 via-fuchsia-700/25 to-violet-900/80 p-6 text-center shadow-[0_0_60px_rgba(217,70,239,0.18)] sm:p-9">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50" style={{ backgroundImage: "radial-gradient(circle at 20% 20%, #fbbf24 1px, transparent 2px), radial-gradient(circle at 80% 60%, #e879f9 1px, transparent 2px)", backgroundSize: "37px 43px, 53px 61px" }} />
          <div className="relative">
            <div className="text-5xl motion-safe:animate-bounce" aria-hidden="true">🏆</div>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.25em] text-amber-200"><T>{"Destino alcançado"}</T></p>
            <h3 className="mt-2 text-3xl font-extrabold text-white sm:text-4xl"><T>{"Você conseguiu!"}</T></h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-violet-100"><T>{"Sua jornada"}</T> <strong>{current.title}</strong> <T>{"chegou ao destino. Foram"}</T> <strong>{done} missões concluídas</strong><T>{". Cada passo fez parte dessa conquista."}</T></p>
            <p className="mt-3 text-sm font-medium text-amber-200"><T>{"✦ MIKA: que conquista incrível! Celebre este momento. Seu próximo sonho já pode começar."}</T></p>
            <JourneyAchievementCard key={current.id} journeyId={current.id} title={current.title} completedCount={done} />
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => { const details = document.getElementById("journey-create-details") as HTMLDetailsElement | null; if (details) { details.open = true; details.scrollIntoView({ behavior: "smooth", block: "start" }); } }} className="rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white"><T>{"🚀 Começar outra aventura"}</T></button>
            </div>
            <p className="mt-4 text-xs text-violet-200"><T>{"Cada missão concluída rende 10 MYRAs uma única vez. O compartilhamento não revela detalhes das missões."}</T></p>
          </div>
        </div>
      )}
      {loading ? <p className="mt-6 text-sm text-slate-300"><T>{"Preparando seu mapa..."}</T></p> : !journeys.length ?
        <p className="mt-6 text-sm text-slate-300"><T>{"Sua aventura começa com um sonho. Crie sua primeira jornada abaixo."}</T></p> :
        <div className="relative mx-auto mt-7 max-w-2xl overflow-hidden rounded-[2rem] border border-violet-300/15 bg-gradient-to-b from-indigo-950 via-violet-950/70 to-slate-950 px-3 py-7 sm:px-7">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: "radial-gradient(circle at 12% 18%, #f0abfc 1px, transparent 2px), radial-gradient(circle at 77% 42%, #fbbf24 1px, transparent 2px), radial-gradient(circle at 48% 78%, #93c5fd 1px, transparent 2px)", backgroundSize: "83px 97px, 131px 113px, 97px 151px" }} />
          <div className="relative mb-7 text-center">
            <span className="inline-flex rounded-full border border-amber-300/40 bg-amber-300/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-amber-200"><T>{"✦ O início da aventura"}</T></span>
            <p className="mt-2 text-xs text-violet-200"><T>{"Seu próximo passo em destaque. Avance no seu ritmo."}</T></p>
            {missions.length > 7 && <p className="mt-2 text-xs text-amber-200">🧭 Mostrando etapas {windowStart + 1}–{windowEnd} de {missions.length}</p>}
          </div>
          <div className="relative">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              <path d="M 50 0 C 50 8, 16 8, 16 17 S 84 27, 84 35 S 16 45, 16 53 S 84 63, 84 71 S 16 81, 16 89 S 50 97, 50 100" fill="none" stroke="#a78bfa" strokeWidth="1.8" strokeDasharray="2 2" opacity=".65" vectorEffect="non-scaling-stroke" />
              <path d="M 50 0 C 50 8, 16 8, 16 17 S 84 27, 84 35 S 16 45, 16 53 S 84 63, 84 71 S 16 81, 16 89 S 50 97, 50 100" fill="none" stroke="#e879f9" strokeWidth=".6" opacity=".4" vectorEffect="non-scaling-stroke" />
            </svg>
            <ol className="relative space-y-5">
              {visibleMissions.map((m, localIndex) => {
                const i = windowStart + localIndex;
                const completed = m.status === "completed";
                const next = !completed && missions.slice(0, i).every(x => x.status === "completed");
                return <li key={m.id} className="space-y-4">
                  {(localIndex === 0 || chapterFor(i) !== chapterFor(i - 1)) && <div className="mx-auto w-fit rounded-2xl border border-fuchsia-300/35 bg-indigo-950/95 px-4 py-3 text-center shadow-lg">
                    <p className="text-xs font-bold uppercase tracking-wider text-fuchsia-200">Capítulo {chapterFor(i) + 1} de {chapterCount}</p>
                    <p className="mt-1 text-sm font-semibold text-white">{chapterName(chapterFor(i))}</p>
                    <p className="mt-1 text-xs text-violet-200">{missions.slice(chapterFor(i) * chapterSize, Math.min(missions.length, (chapterFor(i) + 1) * chapterSize)).filter(item => item.status === "completed").length} conquistas realizadas neste capítulo</p>
                  </div>}
                  <div className={"flex " + (i % 2 ? "justify-end" : "justify-start")}>
                  <button type="button" disabled={!!busy} onClick={() => void complete(m)}
                    aria-label={(completed ? "Reabrir missão: " : "Concluir missão: ") + m.title}
                    className={"group relative w-[78%] min-w-0 rounded-2xl border p-4 text-left shadow-xl backdrop-blur-md transition-all duration-300 hover:-translate-y-1 active:scale-[.98] disabled:opacity-60 sm:w-[69%] " +
                      (completed ? "border-emerald-300/60 bg-emerald-950/90 shadow-emerald-900/20" : next ? "border-amber-300/80 bg-violet-800/95 shadow-fuchsia-600/20 ring-2 ring-fuchsia-400/25" : "border-violet-300/25 bg-slate-900/95")}>
                    <span aria-hidden="true" className={"absolute -top-3 " + (i % 2 ? "-right-2" : "-left-2") + " flex h-9 w-9 items-center justify-center rounded-full border-2 border-violet-200/70 bg-violet-800 text-lg shadow-lg"}>{completed ? "⭐" : next ? "🚀" : "🔮"}</span>
                    <span className="block text-[10px] font-bold uppercase tracking-[.18em] text-violet-200">Etapa {i + 1} · {m.week ? "Semana " + m.week : "Sua missão"}</span>
                    <span className="mt-2 block break-words text-sm font-semibold leading-relaxed text-white sm:text-base">{m.title}</span>
                    <span className="mt-2 block text-xs font-semibold text-cyan-100">Conclusão da missão: {completed ? 100 : 0}% {completed ? "· concluída" : "· pendente"}</span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-cyan-300" style={{ width: (completed ? 100 : 0) + "%" }} /></span>
                    {Array.isArray(reviewSteps[m.id]) && <span className="mt-2 block text-xs text-amber-100">Revisão: {Math.round(reviewSteps[m.id].filter(Boolean).length / 3 * 100)}% ({reviewSteps[m.id].filter(Boolean).length}/3 etapas marcadas; salve a revisão para persistir)</span>}
                    <span className={"mt-3 inline-flex rounded-full px-3 py-1 text-[11px] font-bold " + (completed ? "bg-emerald-400/20 text-emerald-200" : next ? "bg-amber-300/20 text-amber-200" : "bg-white/10 text-violet-200")}><T>{completed ? "✓ Conquista realizada" : next ? "✦ Sua próxima missão" : "◇ Aguardando sua vez"}</T></span>
                  </button>
                  </div>
                  {!completed && current && isStudyGoal(current.title) && <div className={"flex flex-wrap gap-1.5 " + (i % 2 ? "justify-end" : "justify-start")} role="group" aria-label={tx("Material desta missão")}>
                    {studyLinks(current.title, m.title).map(l => l.external
                      ? <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-full border border-white/20 bg-slate-900/90 px-2.5 text-[11px] font-semibold text-slate-100">{l.icon} {tx(l.label)}</a>
                      : <a key={l.label} href={l.href} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-emerald-500 px-2.5 text-[11px] font-semibold text-emerald-950">{l.icon} {tx(l.label)}</a>)}
                  </div>}
                  {educationalLessonFor(m.title) && <div className="mx-auto w-[92%] rounded-xl border border-violet-300/25 bg-slate-900/80 p-3 sm:w-[85%]">
                    <button type="button" onClick={() => void openOfficialLesson(m) } aria-expanded={openLesson === m.id} className="w-full text-left text-xs font-semibold text-amber-200"><T>{openLesson === m.id ? "▾ Fechar treinamento" : "▸ Estudar com a MIKA · Aula e exercício"}</T></button>
                    {openLesson === m.id && (() => { const lesson = educationalLessonFor(m.title)!; return <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-200"><p className="font-bold text-white">{lesson.heading}</p><p>{lesson.explanation}</p><p className="rounded-lg bg-violet-800/25 p-3">{lesson.example}</p><p className="font-semibold text-amber-100">Sua prática: {officialExercises[m.id] ?? (exerciseLoading === m.id ? "Carregando exercício oficial..." : exerciseLoadError[m.id] || "Abra a aula para consultar o exercício.")}</p>
                    <label className="block space-y-2"><span className="block text-xs font-semibold text-violet-100"><T>{"Sua resposta (salve para continuar depois)"}</T></span><textarea value={exerciseAnswers[m.id] ?? ""} disabled={feedbackBusy === m.id || savingExercise === m.id} onChange={event => { setExerciseAnswers(old => ({ ...old, [m.id]: event.target.value.slice(0, 2000) })); setShowReview(null); setAiFeedback(oldFeedback => ({ ...oldFeedback, [m.id]: "" })); setAssessmentResults(previous => { const next = { ...previous }; delete next[m.id]; return next; }); setExerciseMessage(old => ({ ...old, [m.id]: "Resposta alterada. Salve novamente para manter seu histórico atualizado." })); }} rows={4} maxLength={2000} placeholder={tx("Registre seu raciocínio e os exemplos aqui...")} className="w-full rounded-lg border border-violet-300/30 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-400" /></label>
                    <button type="button" disabled={savingExercise === m.id || feedbackBusy === m.id} onClick={() => void saveExercise(m)} className="rounded-lg border border-violet-300/40 px-3 py-2 text-xs font-semibold text-violet-100 disabled:opacity-40"><T>{savingExercise === m.id ? "Salvando..." : "Salvar resposta"}</T></button>
                    {exerciseMessage[m.id] && <p role="status" className="text-xs text-violet-100">{exerciseMessage[m.id]}</p>}
                    <button type="button" disabled={(exerciseAnswers[m.id] ?? "").trim().length < 30 || !!feedbackBusy || !officialExercises[m.id] || exerciseLoading === m.id} onClick={() => void evaluateExercise(m)} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><T>{feedbackBusy === m.id ? "MIKA está avaliando..." : "Avaliar com a MIKA"}</T></button>
                    {aiFeedback[m.id] && <div role="status" className="space-y-3 rounded-lg border border-violet-300/30 bg-violet-800/20 p-3 text-xs leading-relaxed text-white">
                      <p className="whitespace-pre-wrap">{aiFeedback[m.id]}</p>
                      <div className="rounded-lg border border-amber-300/30 bg-amber-300/10 p-3">
                        <p className="font-semibold text-amber-100"><T>{"Próxima ação sugerida"}</T></p>
                        <p className="mt-1"><T>{"Plano de reforço desta missão: use a orientação personalizada acima e pratique por 20 minutos. Nenhuma atividade será adicionada à agenda sem sua confirmação."}</T></p>
                        <ol className="mt-2 list-inside list-decimal space-y-1 text-amber-50">
                          <li><T>{"5 min — retome a habilidade a reforçar identificada pela MIKA."}</T></li>
                          <li><T>{"10 min — resolva o novo exercício proposto, sem consultar a resposta."}</T></li>
                          <li><T>{"5 min — confira os critérios, corrija os erros e registre suas dúvidas."}</T></li>
                        </ol>
                        <div className="mt-3 space-y-2" aria-label={tx("Acompanhar revisão desta missão")}>
                          {["Retome a habilidade a reforçar (5 min)", "Resolva o novo exercício (10 min)", "Confira e registre dúvidas (5 min)"].map((step, index) => (
                            <label key={index} className="flex cursor-pointer items-start gap-2 text-amber-50">
                              <input type="checkbox" className="mt-0.5 accent-amber-400" checked={reviewSteps[m.id]?.[index] ?? false} onChange={event => { setReviewSteps(old => ({ ...old, [m.id]: Array.from({ length: 3 }, (_, i) => i === index ? event.target.checked : (old[m.id]?.[i] ?? false)) })); setReviewStatus(old => ({ ...old, [m.id]: "Alterações não salvas." })); }} />
                              <span>{step}</span>
                            </label>
                          ))}
                          <p role="status" className="text-amber-100">{(reviewSteps[m.id] ?? []).filter(Boolean).length} de 3 etapas concluídas. {reviewStatus[m.id] ?? "Salve para retomar depois."}</p>
                          <button type="button" disabled={reviewSaveBusy !== null} onClick={() => void saveReviewSteps(m.id)} className="rounded-lg border border-amber-200/50 px-3 py-2 font-semibold text-amber-100 disabled:opacity-40"><T>{reviewSaveBusy === m.id ? "Salvando..." : "Salvar progresso da revisão"}</T></button>
                        </div>
                        <button type="button" onClick={() => {
                          const proposal = "Revisão MIKA · " + lesson.heading + "\\nDuração sugerida: 20 minutos\\nObjetivo: aplicar o feedback e refazer o exercício.\\n\\n" + aiFeedback[m.id];
                          void navigator.clipboard.writeText(proposal).then(() => setExerciseMessage(old => ({ ...old, [m.id]: "Proposta copiada. Você pode usá-la para criar uma tarefa na Agenda." }))).catch(() => setExerciseMessage(old => ({ ...old, [m.id]: "Não foi possível copiar a proposta." })));
                        }} className="mt-2 rounded-lg border border-amber-200/50 px-3 py-2 font-semibold text-amber-100"><T>{"Copiar proposta de revisão"}</T></button>
                        <button type="button" onClick={() => setProposedReview(old => old === m.id ? null : m.id)} className="mt-2 ml-2 rounded-lg border border-emerald-200/50 px-3 py-2 font-semibold text-emerald-100"><T>{proposedReview === m.id ? "Ocultar confirmação" : "Adicionar tarefa de revisão"}</T></button>
                        <MikaReviewCalendar key={m.id} title={"Revisão MIKA: " + lesson.heading} />
                        {proposedReview === m.id && <div className="mt-3 space-y-2">
                          <label htmlFor={"review-date-" + m.id} className="block font-semibold text-emerald-100"><T>{"Data desejada para a revisão (opcional)"}</T></label>
                          <input id={"review-date-" + m.id} type="date" disabled={savedReviewTasks[m.id] === true} min={(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); })()} value={reviewDueDates[m.id] ?? ""} onChange={event => setReviewDueDates(old => ({ ...old, [m.id]: event.target.value }))} className="rounded-lg border border-slate-500 bg-slate-900 p-2 text-white" />
                          <p className="text-slate-200"><T>{"A tarefa será criada apenas após sua confirmação. O horário e a duração de 20 minutos ainda não são reservados no calendário."}</T></p>
                          {!savedReviewTasks[m.id] && <TaskConfirmation key={m.id + ":" + (reviewDueDates[m.id] ?? "")} task={{ title: ("Revisar com MIKA: " + lesson.heading).slice(0, 140), priority: "Média", dueDate: reviewDueDates[m.id] || null, completed: false }} onSaved={() => { setSavedReviewTasks(old => ({ ...old, [m.id]: true })); setExerciseMessage(old => ({ ...old, [m.id]: "Tarefa de revisão adicionada às tarefas da MYRYRA." })); }} />}
                          {savedReviewTasks[m.id] && <p role="status" className="text-emerald-100"><T>{"Tarefa de revisão criada. Para evitar duplicidade, esta confirmação foi encerrada."}</T></p>}
                        </div>}
                      </div>
                    </div>}
                    <button type="button" disabled={(exerciseAnswers[m.id] ?? "").trim().length < 30} onClick={() => setShowReview(m.id)} className="rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-40"><T>{"Revisar minha resposta"}</T></button>
                    {showReview === m.id && <div role="status" className="space-y-2 rounded-lg border border-violet-300/30 bg-violet-900/20 p-3 text-xs"><p className="font-bold text-white"><T>{"Checklist para autoavaliação"}</T></p><p><T>{"✓ Você respondeu ao que foi pedido no exercício?"}</T></p><p><T>{"✓ Incluiu um exemplo concreto e explicou seu raciocínio?"}</T></p><p><T>{"✓ Consegue identificar uma limitação ou algo que ainda precisa pesquisar?"}</T></p><p className="text-amber-200"><T>{"Esta revisão é orientativa, não uma correção por IA. A resposta não foi enviada nem salva no servidor. Só marque a missão concluída depois de realizar a prática."}</T></p></div>}<p className="text-xs text-slate-400"><T>{"Este conteúdo é introdutório. Realize o exercício antes de marcar a missão como concluída."}</T></p></div>; })()}
                  </div>}
                </li>;
              })}
            </ol>
            {missions.length > 7 && <div className="relative mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => setShowAllMissions(value => !value)} className="rounded-xl border border-violet-300/40 bg-violet-700/40 px-4 py-3 text-sm font-semibold text-white">{showAllMissions ? "✨ Voltar ao meu próximo passo" : "🗺️ Explorar todas as " + missions.length + " etapas"}</button>
            </div>}
          </div>
          <div className="relative mx-auto mt-8 w-fit rounded-2xl border border-amber-300/50 bg-amber-300/15 px-6 py-4 text-center shadow-[0_0_35px_rgba(251,191,36,0.12)]">
            <span className="block text-3xl" aria-hidden="true">{finished ? "🏆" : "🏰"}</span>
            <span className="mt-1 block text-sm font-bold text-amber-100"><T>{finished ? "Destino conquistado!" : "O destino dos seus sonhos"}</T></span>
          </div>
        </div>}
      {error && (
        <div role="alert" className="fixed inset-x-3 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl border border-rose-400/40 bg-[#2a0f1f]/95 p-4 text-sm text-rose-100 shadow-2xl shadow-black/50 backdrop-blur lg:bottom-6">
          <span aria-hidden="true">⚠️</span>
          <p className="min-w-0 flex-1 leading-5"><T>{error}</T></p>
          <button type="button" onClick={() => setError("")} aria-label={tx("Fechar aviso")} className="-m-1 rounded-lg px-2 py-1 text-rose-200 hover:bg-white/10">✕</button>
        </div>
      )}
      {current && <details id="journey-tools" className="mt-6 rounded-2xl border border-white/10 bg-slate-950/40 p-4">
        <summary className="cursor-pointer list-none">
          <span className="flex items-center justify-between gap-3"><span><span className="block text-sm font-bold text-violet-100"><T>{"🧰 Ferramentas da jornada"}</T></span><span className="mt-1 block text-xs text-slate-400"><T>{"Agenda (inclusive Outlook e Apple), prazo realista, replanejar, dupla de meta, certificado e portfólio."}</T></span></span><span aria-hidden="true" className="text-violet-300">▾</span></span>
        </summary>
        <div className="mt-2">
      {current && <AutopilotToggle journeyId={current.id} />}
      {current && missions.length > 0 && <div id="journey-replan" className="mt-4 scroll-mt-6 rounded-2xl border border-violet-400/30 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-bold text-violet-100"><T>{"✨ Replanejar com a MIKA"}</T></p><p className="mt-1 text-xs text-slate-300"><T>{"Veja uma proposta mais objetiva sem alterar seu progresso."}</T></p></div>
          <button type="button" disabled={!!busy} onClick={() => void previewReplan()} className="rounded-xl border border-violet-300/40 bg-violet-700/50 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><T>{busy === "replan" ? "Preparando..." : "Visualizar novo caminho"}</T></button>
        </div>
        {replan && <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
          <p className="text-sm font-semibold text-emerald-200">🔒 Prévia segura: {replan.preserved.completed.length} conquista(s) preservada(s). Nenhuma MYRA foi alterada.</p>
          <p className="text-xs text-slate-300">Jornada atual: {replan.preserved.existingMissionCount} missões · Proposta: {replan.proposed.length} missões. Esta visualização não substitui a jornada existente.</p>
          {replan.planning?.deadlineNeedsReview && <p role="alert" className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-100"><T>{"⚠ O prazo original já passou. Esta prévia foi criada sem data-alvo. Edite a data da meta antes de decidir sobre um novo planejamento."}</T></p>}
          {replan.planning?.targetDate && <p className="text-xs text-violet-200">Prazo considerado: {replan.planning.targetDate} · Missões ainda não concluídas: {replan.planning.remainingMissions}</p>}
          <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">{replan.proposed.map((m, i) => <li key={i} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-100"><span className="mr-2 text-violet-300">{i + 1}.</span>{m.title}</li>)}</ol>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy || !replan.revision || !!replan.planning?.deadlineNeedsReview || replan.proposed.length === 0} onClick={() => void applyReplan()} className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><T>{busy === "apply-replan" ? "Confirmando..." : "Confirmar novo caminho"}</T></button>
            <button type="button" disabled={!!busy} onClick={() => setReplan(null)} className="rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200"><T>{"Fechar prévia"}</T></button>
          </div>
          <p className="text-xs text-slate-400"><T>{"A confirmação preserva conquistas, MYRAs e missões vinculadas. Missões pendentes sem vínculos poderão ser substituídas."}</T></p>
        </div>}
      </div>}
      {current && !finished && current.status === "active" && <JourneyPacePanel key={"pace-" + current.id + (current.target_date ?? "")} journeyId={current.id} title={current.title} onTargetDateChanged={date => setJourneys(old => old.map(j => j.id === current.id ? { ...j, target_date: date } : j))} />}
      {current && !finished && current.status === "active" && <JourneyAgendaPlanner key={current.id} journeyId={current.id} />}
      {current && !finished && current.status === "active" && <DreamMovementPanel key={"move-" + current.id} journeyId={current.id} />}
      <CalendarFeedPanel />
      {current && done > 0 && <JourneyCertificatePanel key={"cert-" + current.id} journeyId={current.id} />}
      {current && current.status !== "archived" && <JourneyBuddyPanel key={"buddy-" + current.id} journeyId={current.id} />}
      <JourneyPortfolioPanel />
        </div>
      </details>}
      <JourneyFollowingPanel />
      <details className="mt-5 rounded-2xl border border-amber-300/25 bg-amber-300/5 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-amber-200"><T>{"🪙 Meu tesouro MYRA · Histórico de conquistas"}</T></summary>
        <p className="mt-2 text-xs text-violet-200"><T>{"Cada missão pode render 10 MYRAs apenas uma vez. Moedas virtuais, sem valor monetário."}</T></p>
        {myraBalance === null ? <p className="mt-3 text-sm text-slate-300"><T>{"Carregando recompensas..."}</T></p> : myraHistory.length === 0 ?
          <p className="mt-3 text-sm text-slate-300"><T>{"Seu primeiro tesouro aparece quando você concluir uma missão."}</T></p> :
          <ol className="mt-3 space-y-2">
            {myraHistory.map(entry => <li key={entry.mission_id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-violet-100">
              <span><span aria-hidden="true">⭐ </span><T>{"Missão conquistada"}</T> <span className="block text-[11px] text-slate-400">{new Date(entry.created_at).toLocaleDateString("pt-BR")}</span></span>
              <strong className="whitespace-nowrap text-amber-200">+{entry.amount} MYRA</strong>
            </li>)}
          </ol>}
        {myraHistory.length === 10 && <p className="mt-2 text-xs text-slate-400"><T>{"Exibindo as 10 conquistas mais recentes."}</T></p>}
      </details>
      <p className="mt-5 text-center text-xs text-slate-400"><T>{"Cada missão concluída vale 10 MYRAs virtuais, uma única vez. As moedas não possuem valor monetário."}</T></p>
    </section>
  );
}
