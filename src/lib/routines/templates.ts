// Rotinas da MIKA: ready-made automations. Pure data + validation (shared by the page, the API and the dispatcher).

export type RoutineTemplateId = "personalizada" | "bom_dia" | "fechar_dia" | "resumo_semana" | "cofrinho" | "volta_suave" | "estudar" | "tarefas_semana" | "pausa";

export type RoutineTemplate = {
  id: RoutineTemplateId; emoji: string; title: string; description: string;
  hour: number; weekday: number | null; // weekday null = every day; 0 = domingo
};

export const ROUTINE_TEMPLATES: readonly RoutineTemplate[] = [
  { id: "bom_dia", emoji: "☀️", title: "Bom dia com o plano", description: "Todo dia, a MIKA te conta as missões de hoje e o próximo passo do seu sonho.", hour: 7, weekday: null },
  { id: "tarefas_semana", emoji: "🗂️", title: "Montar minha semana", description: "Toda semana, a MIKA cria uma lista de tarefas com as missões dos próximos 7 dias.", hour: 8, weekday: 1 },
  { id: "cofrinho", emoji: "🐷", title: "Quanto guardei?", description: "Uma vez por semana, a MIKA mostra quanto do cofrinho já está guardado e pergunta quanto entrou.", hour: 18, weekday: 5 },
  { id: "volta_suave", emoji: "💜", title: "Se eu sumir, me chame", description: "Se você ficar 3 dias sem avançar, a MIKA manda uma mensagem curta, sem cobrança.", hour: 12, weekday: null },
  { id: "estudar", emoji: "📚", title: "Hora de estudar", description: "No dia que você escolher, a MIKA lembra de estudar 20 minutos com a MIKA Professora.", hour: 19, weekday: 2 },
  { id: "pausa", emoji: "💧", title: "Pausa de 2 minutos", description: "Todo dia, um lembrete para levantar, respirar e beber água.", hour: 15, weekday: null },
  { id: "fechar_dia", emoji: "🌙", title: "Fechar o dia", description: "Toda noite, a MIKA mostra o que você concluiu hoje.", hour: 21, weekday: null },
  { id: "resumo_semana", emoji: "🏁", title: "Resumo da semana", description: "Toda semana, o que você concluiu e o que vem pela frente.", hour: 19, weekday: 0 },
] as const;

export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
export const ROUTINE_HOURS = { min: 5, max: 22 } as const;

/** Routines the person (or the MIKA, on their request) writes: own name and message. */
export const CUSTOM_TEMPLATE = "personalizada" as const;
export const MAX_CUSTOM_ROUTINES = 10;

const tidy = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Validates a custom routine: name, message, hour and an optional weekday (null = every day). */
export type RoutineMode = "lembrete" | "inteligente";

export function parseCustomRoutine(body: Record<string, unknown>): { title: string; message: string; mode: RoutineMode; hour: number; weekday: number | null; enabled: boolean } | { error: string } {
  const mode: RoutineMode = body.mode === "inteligente" ? "inteligente" : "lembrete";
  const title = tidy(body.title, 60), message = tidy(body.message, mode === "inteligente" ? 400 : 200);
  if (title.length < 2) return { error: "Dê um nome para a rotina." };
  if (message.length < (mode === "inteligente" ? 8 : 2)) return { error: mode === "inteligente" ? "Diga o que a MIKA deve fazer na hora marcada." : "Escreva a mensagem que a MIKA vai mandar." };
  const hour = Number(body.hour);
  if (!Number.isInteger(hour) || hour < ROUTINE_HOURS.min || hour > ROUTINE_HOURS.max) return { error: "Escolha um horário entre 5h e 22h." };
  let weekday: number | null = null;
  if (body.weekday !== null && body.weekday !== undefined && body.weekday !== "") {
    weekday = Number(body.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "Escolha um dia da semana." };
  }
  return { title, message, mode, hour, weekday, enabled: body.enabled !== false };
}

/** Smart routines (one AI call per run) switched on at the same time, per plan. Always applied: they cost per run. */
export const SMART_LIMITS = { free: 1, pro: 5, premium: 10 } as const;
/** Without plan limits switched on, everyone gets this many. */
export const SMART_DEFAULT_LIMIT = 3;
/** Smart routines run per dispatcher call (every 5 min), so one call never runs long. */
export const SMART_PER_TICK = 12;

export const SMART_EXAMPLES = [
  { title: "Meu dia", hour: 7, weekday: null, message: "Resuma meu dia: o que tenho de missão hoje e qual o próximo passo do meu sonho." },
  { title: "Cofrinho da semana", hour: 18, weekday: 5, message: "Veja quanto falta no meu cofrinho e sugira quanto guardar esta semana para chegar lá." },
  { title: "Análise da semana", hour: 20, weekday: 0, message: "Analise minha semana: o que concluí, o que ficou para trás e uma dica prática para a próxima." },
] as const;

/** Active routines per plan (applied only when plan limits are enforced). */
export const ROUTINE_LIMITS = { free: 3, pro: ROUTINE_TEMPLATES.length, premium: ROUTINE_TEMPLATES.length } as const;

export const templateById = (id: string) => ROUTINE_TEMPLATES.find(t => t.id === id) ?? null;

/** Validates a POST body; weekly templates keep a weekday, daily ones never have one. */
export function parseRoutineInput(body: Record<string, unknown>): { template: RoutineTemplate; enabled: boolean; hour: number; weekday: number | null } | { error: string } {
  const template = typeof body.template === "string" ? templateById(body.template) : null;
  if (!template) return { error: "Rotina desconhecida." };
  const enabled = body.enabled !== false;
  const hour = body.hour === undefined ? template.hour : Number(body.hour);
  if (!Number.isInteger(hour) || hour < ROUTINE_HOURS.min || hour > ROUTINE_HOURS.max) return { error: "Escolha um horário entre 5h e 22h." };
  let weekday: number | null = null;
  if (template.weekday !== null) {
    weekday = body.weekday === undefined ? template.weekday : Number(body.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "Escolha um dia da semana." };
  }
  return { template, enabled, hour, weekday };
}

/** Is this routine due in this São Paulo local hour? localNow is UTC-shifted to São Paulo. */
export function isRoutineDue(r: { hour: number; weekday: number | null }, localNow: Date) {
  return r.hour === localNow.getUTCHours() && (r.weekday === null || r.weekday === localNow.getUTCDay());
}

/** "Se eu sumir": first nudge after 3 idle days, then every 3 days, and never after 30. */
export const shouldNudgeIdle = (idle: number | null) => idle !== null && idle >= 3 && idle <= 30 && (idle - 3) % 3 === 0;

const WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function scheduleLabel(r: { hour: number; weekday: number | null }, locale: "pt-BR" | "en" = "pt-BR") {
  if (locale === "en") {
    const h = r.hour % 12 === 0 ? 12 : r.hour % 12;
    return `${r.weekday === null ? "Every day" : `Every ${WEEKDAYS_EN[r.weekday]}`} at ${h}${r.hour < 12 ? "am" : "pm"}`;
  }
  return `${r.weekday === null ? "Todo dia" : `Toda ${WEEKDAYS[r.weekday]}`} às ${r.hour}h`.replace("Toda domingo", "Todo domingo").replace("Toda sábado", "Todo sábado");
}
