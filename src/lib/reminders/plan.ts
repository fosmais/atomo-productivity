/**
 * Lembretes da MIKA (app + Telegram): pure helpers used by the 5-minute dispatcher.
 * Kept free of I/O so the rules (when, how often, what text) are easy to test.
 */

const TZ = "America/Sao_Paulo";
const hm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Days after the last activity on which a gentle nudge goes out: never two days in a row, stops after two weeks. */
export const NUDGE_DAYS = [3, 7, 14] as const;
export const isNudgeDay = (idle: number | null) => idle !== null && (NUDGE_DAYS as readonly number[]).includes(idle);

/** Whole days between the latest timestamp and now (null when there is no activity at all). */
export function daysSince(isoList: (string | null | undefined)[], nowMs: number): number | null {
  const last = Math.max(...isoList.map(d => (d ? Date.parse(d) : NaN)).filter(Number.isFinite));
  return Number.isFinite(last) ? Math.floor((nowMs - last) / 86_400_000) : null;
}

/** "Começa em breve": an event starting 10–20 min from now (the dispatcher runs every 5 min; the log dedupes). */
export function startsSoon(startsAtIso: string, nowMs: number): number | null {
  const mins = Math.round((Date.parse(startsAtIso) - nowMs) / 60_000);
  return mins >= 10 && mins <= 20 ? mins : null;
}

/** Text for a reminder the person set on an event ("15 min antes", "1 dia antes"). */
export function eventReminderText(title: string, startsAtIso: string, minutesBefore: number, location?: string | null) {
  const when = minutesBefore >= 1440 ? `Amanhã às ${hm(startsAtIso)}` : minutesBefore >= 60 ? `Às ${hm(startsAtIso)} (em ${Math.round(minutesBefore / 60)} h)` : `Às ${hm(startsAtIso)} (em ${minutesBefore} min)`;
  return {
    title: `⏰ Lembrete: ${title}`.slice(0, 80),
    body: `${when}${location ? ` · ${location.slice(0, 60)}` : ""}.`,
  };
}

export type AgendaInput = {
  events: { title: string; starts_at: string; location?: string | null }[];
  lessons: { topic: string; scheduled_at: string }[];
  tasksToday: string[];
  tasksOverdue: number;
  nextMission: string | null;
};

/** Morning agenda ("Bom dia, essa é a sua agenda"). Returns null on an empty day: no message without content. */
export function agendaMessage(a: AgendaInput): { title: string; body: string; long: string } | null {
  if (!a.events.length && !a.lessons.length && !a.tasksToday.length && !a.tasksOverdue && !a.nextMission) return null;
  const parts: string[] = [];
  if (a.events.length) parts.push(a.events.length === 1 ? "1 compromisso" : `${a.events.length} compromissos`);
  if (a.lessons.length) parts.push(a.lessons.length === 1 ? "1 aula" : `${a.lessons.length} aulas`);
  const tasks = a.tasksToday.length + a.tasksOverdue;
  if (tasks) parts.push(tasks === 1 ? "1 tarefa" : `${tasks} tarefas`);
  const first = [...a.events.map(e => ({ at: e.starts_at, t: e.title })), ...a.lessons.map(l => ({ at: l.scheduled_at, t: `Aula: ${l.topic}` }))]
    .sort((x, y) => x.at.localeCompare(y.at))[0];
  const body = [parts.length ? `Hoje: ${parts.join(" · ")}.` : "", first ? `Primeiro: ${hm(first.at)} ${first.t.slice(0, 50)}.` : a.nextMission ? `Próximo passo: ${a.nextMission.slice(0, 70)}.` : ""]
    .filter(Boolean).join(" ");
  const lines = ["☀️ Bom dia! Essa é a sua agenda de hoje:"];
  for (const e of [...a.events].sort((x, y) => x.starts_at.localeCompare(y.starts_at))) lines.push(`📅 ${hm(e.starts_at)} · ${e.title}${e.location ? ` (${e.location})` : ""}`);
  for (const l of a.lessons) lines.push(`📚 ${hm(l.scheduled_at)} · Aula: ${l.topic}`);
  for (const t of a.tasksToday.slice(0, 8)) lines.push(`☐ ${t}`);
  if (a.tasksToday.length > 8) lines.push(`… e mais ${a.tasksToday.length - 8} tarefas`);
  if (a.tasksOverdue) lines.push(`⚠️ ${a.tasksOverdue === 1 ? "1 tarefa atrasada" : `${a.tasksOverdue} tarefas atrasadas`}`);
  if (a.nextMission) lines.push(`🎯 Próximo passo do sonho: ${a.nextMission}`);
  return { title: "☀️ Bom dia! Sua agenda de hoje", body: body.slice(0, 180), long: lines.join("\n").slice(0, 3500) };
}

/** "Você está há X dias sem rever suas tarefas." */
export function tasksIdleMessage(idle: number, pending: number, overdue: number) {
  return {
    title: "📋 Suas tarefas estão te esperando",
    body: `Faz ${idle} dias que você não revê suas tarefas: ${pending === 1 ? "1 pendente" : `${pending} pendentes`}${overdue ? `, ${overdue} atrasada${overdue === 1 ? "" : "s"}` : ""}. 2 minutinhos já organizam a semana.`,
  };
}

/** Generic "volte para a MIKA" when nothing else applies. */
export function comebackMessage(idle: number) {
  return { title: "💜 A MIKA sente sua falta", body: `Faz ${idle} dias que a gente não se fala. Que tal planejar o seu dia em 1 minuto?` };
}

/** Same notice as plain text for chat apps: title, body (or the long agenda) and the link to open. */
export function chatText(n: { title: string; body: string; long?: string; url?: string }) {
  const link = `https://www.myryra.com${n.url && n.url.startsWith("/") ? n.url : "/hoje"}`;
  // A check-in is a question: answering right here (reply to this message) keeps the conversation going.
  if (/#conversar$/.test(n.url ?? "")) return `${n.title}\n${n.body}\n\n💬 Me responda aqui mesmo: é só responder a esta mensagem.\n👉 Ou continue no app: ${link}`;
  // The daily agenda carries the "how to pause" hint once a day; single reminders stay short.
  return `${n.long ?? `${n.title}\n${n.body}`}\n\n👉 ${link}${n.long ? "\n(Para pausar os lembretes aqui, escreva: parar lembretes)" : ""}`;
}
