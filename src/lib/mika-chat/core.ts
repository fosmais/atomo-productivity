import "server-only";
import OpenAI from "openai";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { EDUCATIONAL_MISSION } from "@/lib/journey/mission-assessment";
import { feasibleLead, parseAgendaItems, startMs, type AgendaItem } from "@/lib/mika-chat/agenda-items";
import { agendaRange, asksAgenda, onlyPeriod } from "@/lib/mika-chat/agenda-query";
import { agendaView } from "@/lib/mika-chat/agenda-view";
import { asksReminder, chatReminder } from "@/lib/mika-chat/reminder";
import { chatDeal } from "@/lib/mika-chat/deal-chat";
import { NEED_ALL, bareAnswer, maybeAfternoon, whenReply } from "@/lib/mika-chat/when-reply";
import { ASK_EVENT, LINK_CODE, dueFromText, helpFor, linkFor, quickIntent, FOCUS_REPLY, FOCUS_RULE, REMINDERS_IN_APP, remindersInChat, type ChannelName } from "@/lib/whatsapp/brain";

/**
 * MIKA in a chat app (WhatsApp, Telegram): one brain, one set of rules.
 * Each channel brings its own tables (link, one-time codes, idempotency log), sender and media downloader.
 */
export type ChatInbound = { id: string; from: string; kind: "text" | "audio" | "image"; text: string; mediaId: string | null; name: string | null; replyTo?: string | null };
export type Channel = {
  name: ChannelName;
  tables: { links: string; codes: string; messages: string; idCol: string; msgIdCol: string };
  send: (to: string, body: string) => Promise<boolean>;
  download: (mediaId: string) => Promise<{ bytes: Buffer; mime: string } | null>;
  /** Paid channels: false when the month's limit was reached (the gate itself warns the person). */
  gate?: (from: string) => Promise<boolean>;
  /** Only agenda, tasks and missions here; anything else goes to the app. */
  focused?: boolean;
};

const DAILY_CAP = 40;
const UNLINKED_REPLIES = 3; // per day, unlinked sender on a paid channel
const LINK_TRIES_PER_SENDER = 12; // per hour, unlinked sender: ~1 in 80k chance per hour of guessing a live code
type Admin = ReturnType<typeof createSupabaseAdmin>;

export async function handleChatMessage(ch: Channel, m: ChatInbound) {
  const admin = createSupabaseAdmin();
  const sendText = (to: string, text: string) => ch.send(to, text);
  const HELP = helpFor(ch.name);
  const { data: link } = await admin.from(ch.tables.links).select("owner_id").eq(ch.tables.idCol, m.from).maybeSingle();
  // Idempotency: the platform may deliver the same message more than once.
  const { error: dup } = await admin.from(ch.tables.messages).insert({ [ch.tables.msgIdCol]: m.id, [ch.tables.idCol]: m.from, owner_id: link?.owner_id ?? null });
  if (dup) return;
  if (ch.gate && !(await ch.gate(m.from))) return;

  if (!link) {
    const code = m.text.replace(/\s+/g, " ").match(LINK_CODE)?.[1];
    if (code) {
      // Anti brute-force: link codes are 6 digits, so cap guesses per sender (all of a sender's unlinked messages count).
      const { count: mine } = await admin.from(ch.tables.messages).select(ch.tables.msgIdCol, { count: "exact", head: true })
        .eq(ch.tables.idCol, m.from).is("owner_id", null).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
      if ((mine ?? 0) > LINK_TRIES_PER_SENDER) {
        if ((mine ?? 0) === LINK_TRIES_PER_SENDER + 1) await sendText(m.from, "Muitas tentativas de conexão. Espere uma hora e gere um novo código no app.");
        return;
      }
      const { data: row } = await admin.from(ch.tables.codes).select("owner_id,expires_at").eq("code", code).maybeSingle();
      if (row && Date.parse(row.expires_at) > Date.now()) {
        await admin.from(ch.tables.links).delete().or(`${ch.tables.idCol}.eq.${m.from},owner_id.eq.${row.owner_id}`);
        const { error } = await admin.from(ch.tables.links).insert({ owner_id: row.owner_id, [ch.tables.idCol]: m.from });
        await admin.from(ch.tables.codes).delete().eq("owner_id", row.owner_id);
        await sendText(m.from, error ? "Não consegui conectar agora. Gere um novo código no app e tente de novo." : `Pronto, conectado! 💜\n\n${HELP}`);
        return;
      }
      await sendText(m.from, `Esse código expirou ou não existe. No app, abra Você → ${ch.name} e gere um novo.`);
      return;
    }
    // Paid channel: strangers cannot spend the month's replies.
    if (ch.gate) {
      const { count: today } = await admin.from(ch.tables.messages).select(ch.tables.msgIdCol, { count: "exact", head: true })
        .eq(ch.tables.idCol, m.from).is("owner_id", null).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
      if ((today ?? 0) > UNLINKED_REPLIES) return;
    }
    await sendText(m.from, `Oi! Eu sou a MIKA, da MYRYRA ✦ Para conversar comigo aqui, abra o app em myryra.com → Você → *Conectar ${ch.name}* e toque no botão que aparecer.`);
    return;
  }

  const ownerId = link.owner_id as string;
  const { count } = await admin.from(ch.tables.messages).select(ch.tables.msgIdCol, { count: "exact", head: true })
    .eq(ch.tables.idCol, m.from).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) > DAILY_CAP) { if ((count ?? 0) === DAILY_CAP + 1) await sendText(m.from, "Chegamos ao limite de mensagens de hoje por aqui. Continue no app: https://www.myryra.com/hoje"); return; }

  // 1) Áudio vira texto (Whisper) e segue o mesmo caminho do texto.
  let text = m.text;
  if (m.kind === "audio") {
    const heard = await transcribe(ch, m.mediaId!);
    if (!heard) { await sendText(m.from, "Não consegui ouvir esse áudio. Pode mandar de novo ou escrever?"); return; }
    text = heard;
  }
  // 2) Foto: convite, panfleto, cartão de consulta → agenda; foto com "prova/missão" → prova de missão.
  if (m.kind === "image") { await sendText(m.from, await fromImage(ch, admin, ownerId, m.mediaId!, text)); return; }

  const echo = m.kind === "audio" ? `🎙️ Entendi: “${text.slice(0, 200)}”\n\n` : "";
  const quick = quickIntent(text);
  if (quick?.kind === "help") { await sendText(m.from, HELP); return; }
  if (quick?.kind === "unlink") {
    await admin.from(ch.tables.links).delete().eq("owner_id", ownerId);
    await sendText(m.from, `${ch.name} desconectado da sua conta. Para voltar, conecte de novo pelo app.`);
    return;
  }
  if (quick?.kind === "reminders") {
    if (!remindersInChat(ch.name)) { await sendText(m.from, REMINDERS_IN_APP); return; }
    const { error } = await admin.from(ch.tables.links).update({ reminders: quick.on }).eq("owner_id", ownerId);
    await sendText(m.from, error ? "Não consegui mudar seus lembretes agora. Tente de novo em instantes."
      : quick.on ? "🔔 Lembretes ligados! Te mando a agenda às 7h, aviso antes dos compromissos e dou um toque quando as tarefas ficarem paradas."
      : "🔕 Lembretes pausados aqui. Para voltar, escreva: ativar lembretes");
    return;
  }
  // "Churrasco com a turma, sábado ou domingo às 13h": a link for the group, not two commitments.
  if (!ch.focused && quick?.kind !== "task" && checkinContext(m.replyTo, text) === text) {
    const deal = await chatDeal(admin, ownerId, text, m.name);
    if (deal) { await sendText(m.from, echo + deal[0]); if (deal[1]) await sendText(m.from, deal[1]); return; }
  }
  // Relative times are computed here: the reminder goes out at the right minute, whatever the AI would say.
  const soon = chatReminder(text);
  if (soon) { await sendText(m.from, echo + await createReminder(ch, admin, ownerId, soon.title, Date.now() + soon.minutes * 60_000)); return; }
  // "05h" after "Que horas é?": finishes what was just noted, without keeping the conversation.
  const when = m.replyTo && checkinContext(m.replyTo, text) !== text ? null : whenReply(text, s => agendaRange(s, Date.now()));
  if (when && quick?.kind !== "today") {
    const done = await finishDraft(ch, admin, ownerId, when, text);
    if (done) { await sendText(m.from, echo + done); return; }
    if (when.time) { await sendText(m.from, echo + `O que é ${when.date ? "nesse dia " : ""}às ${when.time}? ${NEED_ALL}`); return; }
  }
  if (!m.replyTo && bareAnswer(text)) { await sendText(m.from, echo + NEED_ALL); return; }
  // Before "ask_event": "quero ver minha agenda" asks to see, not to create.
  if (quick?.kind !== "today" && (asksAgenda(text) || onlyPeriod(text))) { await sendText(m.from, echo + await agendaView(admin, ownerId, agendaRange(text, Date.now()))); return; }
  if (quick?.kind === "ask_event") { await sendText(m.from, echo + ASK_EVENT); return; }
  if (quick?.kind === "today") { await sendText(m.from, echo + await todaySummary(admin, ownerId)); return; }
  if (quick?.kind === "task" && !(asksReminder(text) && TIMED.test(text))) { await sendText(m.from, echo + await createTask(admin, ownerId, quick.title, ch.name)); return; }
  if (PROOF.test(text)) { await sendText(m.from, echo + await missionProof(admin, ownerId, text, null)); return; }
  await sendText(m.from, echo + await understand(ch, admin, ownerId, checkinContext(m.replyTo, text)));
}

/** A reply to the MIKA's check-in ("A MIKA quer saber" / "Que tal voltar hoje?") carries the question, so the answer continues the conversation. */
export function checkinContext(replyTo: string | null | undefined, text: string): string {
  if (!replyTo || !/A MIKA quer saber|Que tal voltar hoje/i.test(replyTo)) return text;
  const question = replyTo.split("\n").filter(l => l.trim() && !/^(👉|💬 Me responda)/.test(l.trim())).join(" ").slice(0, 300);
  return `[Contexto: a MIKA perguntou: "${question}"] Resposta da pessoa: ${text}`;
}

async function todaySummary(admin: Admin, ownerId: string) {
  const now = new Date();
  const end = new Date(now.getTime() + 36 * 3_600_000).toISOString();
  const [{ data: events }, { data: lessons }, { data: journeys }] = await Promise.all([
    admin.from("events").select("title,starts_at").eq("user_id", ownerId).is("deleted_at", null).gte("starts_at", now.toISOString()).lte("starts_at", end).order("starts_at").limit(5),
    admin.from("mika_teacher_sessions").select("topic,scheduled_at").eq("owner_id", ownerId).gte("scheduled_at", now.toISOString()).lte("scheduled_at", end).order("scheduled_at").limit(3),
    admin.from("myryra_journeys").select("id,title").eq("owner_id", ownerId).neq("status", "archived").limit(3),
  ]);
  const hh = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const lines = ["*Seu dia com a MIKA* ✦"];
  for (const e of events ?? []) lines.push(`📅 ${hh(e.starts_at as string)} · ${e.title}`);
  for (const l of lessons ?? []) lines.push(`✎ ${hh(l.scheduled_at as string)} · Aula: ${l.topic}`);
  if (journeys?.length) {
    const { data: missions } = await admin.from("myryra_journey_missions").select("journey_id,title,status,created_at").in("journey_id", journeys.map(j => j.id)).neq("status", "verified").order("created_at").limit(20);
    for (const j of journeys) { const next = missions?.find(x => x.journey_id === j.id); if (next) lines.push(`🎯 ${j.title}: ${next.title}`); }
  }
  if (lines.length === 1) lines.push("Nada marcado para as próximas horas. Quer que eu anote algo? Escreva *anotar ...*");
  lines.push("", "Abrir no app: https://www.myryra.com/hoje");
  return lines.join("\n");
}

const askTime = (what: string, date: string) => `✅ Anotei *${what.slice(0, 80)}* para ${date.slice(8, 10)}/${date.slice(5, 7)}. Que horas é? Responda só o horário, por exemplo: *15h*. Sem horário, fica como tarefa desse dia.`;
const DRAFT_MS = 15 * 60_000;

/** The task or commitment the person just created here, completed or corrected by a message that is only a day/hour. */
async function finishDraft(ch: Channel, admin: Admin, ownerId: string, w: { date: string | null; time: string | null }, original: string): Promise<string | null> {
  const since = new Date(Date.now() - DRAFT_MS).toISOString();
  const { data: plan } = await admin.from("plans").select("id").eq("user_id", ownerId).eq("title", `Tarefas do ${ch.name}`).maybeSingle();
  const [tasks, events] = await Promise.all([
    plan ? admin.from("tasks").select("id,title,due_date,created_at").eq("user_id", ownerId).eq("plan_id", plan.id).eq("completed", false).is("deleted_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(1) : null,
    admin.from("events").select("id,title,starts_at,ends_at,created_at").eq("user_id", ownerId).eq("notes", `Criado pela MIKA no ${ch.name}`).is("deleted_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(2),
  ]);
  const task = tasks?.data?.[0], event = events.data?.length === 1 ? events.data[0] : null;
  if (event && (!task || event.created_at > task.created_at)) {
    const old = new Date(Date.parse(event.starts_at) - 3 * 3_600_000).toISOString();
    const { data: reminders } = await admin.from("event_reminders").select("id").eq("event_id", event.id).limit(1);
    if (reminders?.length) return null; // its reminder has its own time: changed in the app
    const start = startMs(w.date ?? old.slice(0, 10), w.time ?? old.slice(11, 16));
    if (!Number.isFinite(start) || start <= Date.now()) return "Esse horário já passou. Me diga outro. 🙂";
    const { error } = await admin.from("events").update({ starts_at: new Date(start).toISOString(), ends_at: new Date(start + Math.max(0, Date.parse(event.ends_at) - Date.parse(event.starts_at))).toISOString() }).eq("id", event.id).eq("user_id", ownerId);
    const d = new Date(start - 3 * 3_600_000).toISOString();
    return error ? "Não consegui mudar o horário agora. Tente de novo em instantes." : `📅 Mudei: *${event.title}*, ${d.slice(8, 10)}/${d.slice(5, 7)} às ${d.slice(11, 16)}.`;
  }
  if (!task) return null;
  const title = String(task.title).replace(/\s+(?:(?:para|pra|no|na|dia)\s+)*(?:hoje|amanh[ãa]|\d{1,2}\/\d{1,2})\s*$/i, "").trim() || String(task.title);
  const date = w.date ?? (task.due_date as string | null);
  if (!w.time) {
    const { error } = await admin.from("tasks").update({ due_date: date }).eq("id", task.id).eq("user_id", ownerId);
    return error || !date ? "Não consegui mudar o dia agora. Tente de novo em instantes." : askTime(title, date);
  }
  if (!date) return `Que dia é *${title.slice(0, 80)}*? Responda o dia e a hora, por exemplo: *amanhã às ${w.time}*.`;
  return createEvent(ch, admin, ownerId, title, date, w.time, null, original, task.id as string);
}

async function createTask(admin: Admin, ownerId: string, text: string, channel: ChannelName, day: string | null = null) {
  const title = text.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!/[\p{L}\p{N}]/u.test(title)) return "Me diga o que anotar, por exemplo: *anotar pagar o IPVA amanhã*.";
  const due = day ?? dueFromText(title, Date.now());
  let { data: plan } = await admin.from("plans").select("id").eq("user_id", ownerId).eq("title", `Tarefas do ${channel}`).maybeSingle();
  if (!plan) ({ data: plan } = await admin.from("plans").insert({ user_id: ownerId, title: `Tarefas do ${channel}` }).select("id").single());
  if (!plan) return "Não consegui anotar agora. Tente de novo em instantes.";
  const { error } = await admin.from("tasks").insert({ plan_id: plan.id, user_id: ownerId, title, priority: "Normal", due_date: due, completed: false });
  return error ? "Não consegui anotar agora. Tente de novo em instantes." : `✅ Anotado${due ? ` para ${due.slice(8, 10)}/${due.slice(5, 7)}` : ""}: ${title}\nEstá em Organiza → Tarefas.`;
}

const TIMED = /\b\d{1,2}\s*(?:h\b|h\d{2}|:\d{2}|horas?\b)|\bmeio[- ]dia\b/i;
const PROOF = /^(prova|provei|miss[aã]o feita|fiz a miss[aã]o|conclu[ií] a miss[aã]o)\b/i;
const SP = "-03:00";
const todaySP = () => { const d = new Date(Date.now() - 3 * 3_600_000); return `${d.toISOString().slice(0, 10)}, ${new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(d)}, agora são ${d.toISOString().slice(11, 16)}`; };
const ai = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 20000, maxRetries: 0 });
const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };

const UNDERSTAND = {
  type: "object", additionalProperties: false, required: ["route", "reply", "title", "date", "time", "location", "route_text", "items"],
  properties: {
    items: { type: "array", items: { type: "object", additionalProperties: false, required: ["kind", "title", "date", "time", "location", "remind_minutes"],
      properties: { kind: { type: "string", enum: ["event", "task"] }, title: { type: "string" }, date: nullableString, time: nullableString, location: nullableString, remind_minutes: { anyOf: [{ type: "integer" }, { type: "null" }] } } } },
    route: { type: "string", enum: ["event", "task", "view", "content", "concierge", "lesson", "journey", "none"] },
    reply: { type: "string" }, title: { type: "string" }, date: nullableString, time: nullableString, location: nullableString, route_text: { type: "string" },
  },
} as const;
const RULES = [
  "Você é a MIKA, assistente da MYRYRA, num chat de mensagens, em português do Brasil, calorosa e breve (até 2 frases em reply, exceto em 'content').",
  "route 'event': compromisso com dia E horário (consulta, reunião, festa, aula marcada). 'task': algo que a PESSOA precisa lembrar de fazer (anotar, lembrar, pagar, comprar), com ou sem data, sem horário marcado. 'content': a pessoa pede para VOCÊ criar ou escrever algo agora (treino, receita, cardápio, lista de compras, roteiro do dia, mensagem, ideias, resumo): NÃO é tarefa; escreva o conteúdo completo em reply, pronto para usar, em tópicos curtos, até 1200 caracteres, adaptado ao pedido; se for exercício, inclua aquecimento e uma frase curta de segurança (respeitar limites, parar se sentir dor). 'concierge': sair, comer, hotel, viagem. 'lesson': aprender algo. 'journey': sonho/meta longa. 'none': o resto.",
  "route 'view': a pessoa PERGUNTA o que já tem na agenda ou nas tarefas (quais compromissos, o que tenho amanhã, estou livre sexta, que horas é minha consulta): date com o dia perguntado ou null. Nunca use 'event' para uma pergunta, e nunca invente compromissos em reply.",
  "Se a mensagem começa com [Contexto: a MIKA perguntou ...], é a resposta ao check-in do sonho: use route 'none' com reply acolhedora, curta, que responda ao que a pessoa contou e proponha um próximo passo pequeno de hoje (a não ser que ela peça claramente para anotar ou agendar algo).",
  "Se a pessoa pede para marcar, agendar ou abrir um compromisso sem dizer o que é, o dia ou o horário, use route 'event' com date/time null (nunca 'task'); o title é o nome do compromisso (ex.: 'Dentista'), não o pedido.",
  "date AAAA-MM-DD (resolva 'amanhã', 'quinta' etc. a partir de hoje), time HH:MM 24h, ou null. title curto e claro. location só se dita. route_text: o pedido resumido para abrir no app.",
  "Você NÃO vê as mensagens anteriores: nunca faça uma pergunta que dependa da próxima resposta ('quer que eu organize?', 'posso agendar?'). Quando faltar algo, diga em uma frase o que a pessoa pode escrever, tudo numa mensagem só.",
  "Nunca diga que reservou, pagou ou marcou com terceiros. Não peça senha, documento ou cartão. Sem conselho médico, jurídico ou financeiro.",
].join("\n");

const MANY_RULE = "items: se a mensagem tiver MAIS DE UM compromisso ou tarefa, use route 'event' e preencha items com um objeto para CADA um, sem juntar nem omitir (kind 'event' com dia e horário, 'task' sem horário; remind_minutes 5, 10, 15, 30, 60 ou 1440, com folga para o deslocamento dito mais 15 min). Preparo pedido antes de um compromisso é um item próprio, cerca de 1 hora antes de sair. Com um item só, ou em outras rotas, items = [].";

type Understood = { route: string; reply: string; title: string; date: string | null; time: string | null; location: string | null; route_text: string; items?: unknown };

async function act(ch: Channel, admin: Admin, ownerId: string, u: Understood, original: string) {
  const items = u.route === "event" || u.route === "task" ? parseAgendaItems(u.items) : [];
  if (items.length > 1) return createMany(ch, admin, ownerId, items);
  if (u.route === "view") return agendaView(admin, ownerId, agendaRange(original, Date.now(), u.date));
  if (u.route === "event" && u.title && u.date && u.time && asksReminder(original)) {
    const at = startMs(u.date, u.time);
    if (Number.isFinite(at) && at > Date.now()) return createReminder(ch, admin, ownerId, u.title, at);
  }
  if (u.route === "event" && u.title && u.date && u.time) return createEvent(ch, admin, ownerId, u.title, u.date, u.time, u.location, original);
  // A compromisso without day or time is not a task: ask for what is missing instead of noting the request itself.
  if (u.route === "event") {
    const what = (u.title || "").trim();
    if (!what || !u.date) return ASK_EVENT;
    // Noted right away as a task of that day: the next message can be just the hour, and nothing is lost without it.
    const noted = await createTask(admin, ownerId, what, ch.name, u.date);
    return noted.startsWith("✅") ? askTime(what, u.date) : noted;
  }
  if (u.route === "task") return createTask(admin, ownerId, u.date ? `${u.title || original} ${u.date.slice(8, 10)}/${u.date.slice(5, 7)}` : (u.title || original), ch.name);
  if (u.route === "content" && ch.focused) {
    return /treino|exerc|corr|academia|muscula|caminhad/i.test(original) ? `${FOCUS_REPLY}\n\n🎯 Quer um plano com missões semanais? ${linkFor("journey", u.route_text || original)}` : FOCUS_REPLY;
  }
  if (u.route === "content" && u.reply.trim()) {
    const tip = /treino|exerc|corr|academia|muscula|caminhad/i.test(original) ? `\n\n🎯 Quer transformar isso numa rotina com missões semanais? ${linkFor("journey", u.route_text || original)}` : "";
    return `${u.reply.slice(0, 3200)}${tip}\n\nSe quiser guardar, responda: anotar ${(u.title || "isso").slice(0, 60)}`;
  }
  if (u.route === "concierge" || u.route === "lesson" || u.route === "journey") {
    const label = u.route === "concierge" ? "Ver o plano com lugares e agenda" : u.route === "lesson" ? "Começar a aula" : "Montar meu plano";
    return `${u.reply.slice(0, 600)}\n\n👉 ${label}: ${linkFor(u.route, u.route_text || original)}`;
  }
  return u.reply.slice(0, 600) || helpFor(ch.name);
}

/** Texto (ou áudio transcrito): entende e age — compromisso, tarefa, link para o app ou resposta. */
async function understand(ch: Channel, admin: Admin, ownerId: string, text: string) {
  if (!process.env.OPENAI_API_KEY) return helpFor(ch.name);
  try {
    const r = await ai().responses.create({
      model: "gpt-4.1-mini", store: false, max_output_tokens: 1500, instructions: `${RULES}\n${ch.focused ? `${FOCUS_RULE}\n` : ""}${MANY_RULE}\nHoje é ${todaySP()} (America/Sao_Paulo).`, input: text.slice(0, 1000),
      text: { format: { type: "json_schema", name: "mika_chat", strict: true, schema: UNDERSTAND as unknown as Record<string, unknown> } },
    });
    return await act(ch, admin, ownerId, JSON.parse(r.output_text) as Understood, text);
  } catch { return "Tive um probleminha agora. Tente de novo em instantes ou abra o app: https://www.myryra.com/hoje"; }
}

async function transcribe(ch: Channel, mediaId: string) {
  if (!process.env.OPENAI_API_KEY) return null;
  const media = await ch.download(mediaId);
  if (!media || !/^audio\//.test(media.mime)) return null;
  try {
    const ext = media.mime.includes("ogg") ? "ogg" : media.mime.includes("mpeg") ? "mp3" : media.mime.includes("mp4") || media.mime.includes("aac") ? "m4a" : "ogg";
    const file = new File([new Uint8Array(media.bytes)], `audio.${ext}`, { type: media.mime });
    const t = await ai().audio.transcriptions.create({ file, model: "whisper-1", language: "pt" });
    return t.text.trim().slice(0, 1000) || null;
  } catch { return null; }
}

const IMAGE = {
  type: "object", additionalProperties: false, required: ["route", "reply", "title", "date", "time", "location", "route_text"],
  properties: {
    route: { type: "string", enum: ["event", "task", "proof", "none"] },
    reply: { type: "string" }, title: { type: "string" }, date: nullableString, time: nullableString, location: nullableString, route_text: { type: "string" },
  },
} as const;

/** Foto → compromisso (convite, panfleto, cartão de consulta), tarefa, ou prova de missão. */
async function fromImage(ch: Channel, admin: Admin, ownerId: string, mediaId: string, caption: string) {
  if (!process.env.OPENAI_API_KEY) return helpFor(ch.name);
  const media = await ch.download(mediaId);
  if (!media || !/^image\/(jpeg|png|webp)$/.test(media.mime)) return "Não consegui abrir essa imagem. Pode mandar de novo (JPG ou PNG)?";
  if (PROOF.test(caption)) return missionProof(admin, ownerId, caption, media);
  try {
    const r = await ai().responses.create({
      model: "gpt-4.1-mini", store: false, max_output_tokens: 400,
      instructions: `${RULES}\nVocê recebeu uma FOTO. route 'event' se ela mostra um evento com data e horário (convite, ingresso, panfleto, cartão de retorno médico); 'task' se mostra algo a fazer (lista, recado); 'proof' se a pessoa mostra algo que fez para uma meta; 'none' se não der para entender. Leia só o que está visível; não invente data ou horário. Hoje é ${todaySP()}.`,
      input: [{ role: "user", content: [
        { type: "input_text", text: caption ? `Legenda: ${caption}` : "Sem legenda." },
        { type: "input_image", image_url: `data:${media.mime};base64,${media.bytes.toString("base64")}`, detail: "auto" },
      ] }],
      text: { format: { type: "json_schema", name: "mika_chat_image", strict: true, schema: IMAGE as unknown as Record<string, unknown> } },
    });
    const u = JSON.parse(r.output_text) as Understood;
    if (u.route === "proof") return missionProof(admin, ownerId, caption || u.title, media);
    if (u.route === "none") return "Não consegui entender essa imagem. Se for um convite ou consulta, mande uma foto mais nítida da data e do horário. 🙂";
    return await act(ch, admin, ownerId, u, caption);
  } catch { return "Tive um probleminha para ler a imagem. Tente de novo em instantes."; }
}

async function createEvent(ch: Channel, admin: Admin, ownerId: string, title: string, date: string, time: string, location: string | null, original = "", draftId: string | null = null) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return createTask(admin, ownerId, title, ch.name);
  const start = Date.parse(`${date}T${time}:00${SP}`);
  if (Number.isNaN(start) || start < Date.now() - 60_000) return `Esse horário já passou (${date.slice(8, 10)}/${date.slice(5, 7)} às ${time}). Me diga a data certa que eu agendo. 🙂`;
  const clean = title.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!/[\p{L}\p{N}]/u.test(clean)) return "Me diga o nome do compromisso, por exemplo: dentista quinta às 15h.";
  const { error } = await admin.from("events").insert({ user_id: ownerId, title: clean, starts_at: new Date(start).toISOString(), ends_at: new Date(start + 60 * 60_000).toISOString(),
    location: location?.slice(0, 200) || null, notes: `Criado pela MIKA no ${ch.name}`, event_type: "appointment", blocks_time: false, category: "personal" });
  if (error) return "Não consegui colocar na agenda agora. Tente de novo em instantes.";
  // The commitment replaces the task noted while the hour was missing.
  const draft = admin.from("tasks").update({ deleted_at: new Date().toISOString() }).eq("user_id", ownerId).eq("completed", false).is("deleted_at", null);
  await (draftId ? draft.eq("id", draftId) : draft.eq("title", clean).eq("due_date", date).gte("created_at", new Date(Date.now() - DRAFT_MS).toISOString()));
  const later = maybeAfternoon(time, original);
  return `📅 Agendado: ${clean}, ${date.slice(8, 10)}/${date.slice(5, 7)} às ${time}${location ? ` · ${location}` : ""}.${later ? `\nSe era da tarde, responda: *${later}*.` : ""}\nEstá na sua agenda MYRYRA (Organiza → Agenda). Se algo estiver errado, ajuste por lá.`;
}

/** One loose reminder, at its own time. On Telegram it arrives here; WhatsApp cannot be written to later, so it goes by e-mail. */
async function createReminder(ch: Channel, admin: Admin, ownerId: string, title: string, at: number) {
  const { data: link } = await admin.from(ch.tables.links).select("reminders").eq("owner_id", ownerId).maybeSingle();
  const here = remindersInChat(ch.name) && link?.reminders === true;
  const start = Math.ceil(at / 60_000) * 60_000;
  const { data, error } = await admin.rpc("myryra_step_create", { p_owner: ownerId, p_title: title.slice(0, 120), p_at: new Date(start).toISOString(), p_email: !here });
  if (error || typeof data !== "string") return error?.message === "DAILY_LIMIT" ? "Você já marcou bastante coisa hoje. Use a agenda do app para o resto: https://www.myryra.com/dashboard" : "Não consegui marcar esse lembrete agora. Tente de novo em instantes.";
  const d = new Date(start - 3 * 3_600_000).toISOString();
  return `🔔 Lembrete marcado: *${title.slice(0, 120)}*, ${d.slice(8, 10)}/${d.slice(5, 7)} às ${d.slice(11, 16)}.\n${here ? "Te aviso aqui no Telegram" : "Te aviso no e-mail da sua conta"} (pode chegar até 5 minutos depois).`;
}

/** Several items in one message: one row each, and the reply lists only what the database confirmed. */
async function createMany(ch: Channel, admin: Admin, ownerId: string, items: AgendaItem[]) {
  const saved: string[] = [], failed: string[] = [];
  for (const i of items) {
    const when = i.date ? `${i.date.slice(8, 10)}/${i.date.slice(5, 7)}${i.time ? ` às ${i.time}` : ""}` : "sem data";
    if (i.kind === "task") {
      const ok = (await createTask(admin, ownerId, i.date ? `${i.title} ${i.date.slice(8, 10)}/${i.date.slice(5, 7)}` : i.title, ch.name)).startsWith("✅");
      (ok ? saved : failed).push(`✅ ${i.title} · ${when}`);
      continue;
    }
    const start = startMs(i.date!, i.time!);
    if (start <= Date.now()) { failed.push(`${i.title} · ${when} (esse horário já passou)`); continue; }
    const { data: event, error } = await admin.from("events").insert({ user_id: ownerId, title: i.title, starts_at: new Date(start).toISOString(), ends_at: new Date(start + 3_600_000).toISOString(),
      location: i.location, notes: `Criado pela MIKA no ${ch.name}`, event_type: "appointment", blocks_time: false, category: "personal" }).select("id").single();
    if (error || !event) { failed.push(`${i.title} · ${when}`); continue; }
    const lead = feasibleLead(start, i.remindMinutes, Date.now());
    const { error: reminderError } = lead === null ? { error: true } : await admin.from("event_reminders").insert({ user_id: ownerId, event_id: event.id, minutes_before: lead, remind_at: new Date(start - lead * 60_000).toISOString(), channel: "in_app", status: "pending" });
    saved.push(`📅 ${i.title} · ${when}${reminderError || lead === null ? " (sem lembrete)" : ` · 🔔 ${lead === 1440 ? "1 dia" : lead === 60 ? "1 h" : `${lead} min`} antes`}`);
  }
  const { data: link } = await admin.from(ch.tables.links).select("reminders").eq("owner_id", ownerId).maybeSingle();
  return [
    saved.length ? `Salvei ${saved.length} de ${items.length}:\n${saved.join("\n")}` : "Não consegui salvar nenhum item agora.",
    failed.length ? `⚠️ Não salvei:\n${failed.join("\n")}` : "",
    !remindersInChat(ch.name) ? (saved.some(s => s.includes("🔔")) ? REMINDERS_IN_APP : "") : link?.reminders === false ? "🔕 Seus lembretes estão pausados aqui. Para receber, escreva: ativar lembretes" : "",
    saved.length ? "Para ajustar: Organiza, no app." : "",
  ].filter(Boolean).join("\n\n");
}

const PROOF_SCHEMA = {
  type: "object", additionalProperties: false, required: ["mission", "accepted", "feedback"],
  properties: { mission: { type: "integer" }, accepted: { type: "boolean" }, feedback: { type: "string" } },
} as const;

/** Prova de missão pelo WhatsApp: a MIKA confere a prova; aulas continuam exigindo a avaliação no app. */
async function missionProof(admin: Admin, ownerId: string, text: string, media: { bytes: Buffer; mime: string } | null) {
  const { data: journeys } = await admin.from("myryra_journeys").select("id,title").eq("owner_id", ownerId).eq("status", "active").limit(10);
  const ids = (journeys ?? []).map(j => j.id as string);
  if (!ids.length) return "Você ainda não tem uma jornada ativa. Comece pelo app: https://www.myryra.com/journey";
  const { data: pending } = await admin.from("myryra_journey_missions").select("id,journey_id,title,status,created_at").in("journey_id", ids).neq("status", "completed").order("created_at").limit(60);
  const options = ids.map(id => pending?.find(p => p.journey_id === id)).filter((x): x is NonNullable<typeof x> => Boolean(x)).slice(0, 5);
  if (!options.length) return "Todas as suas missões estão concluídas! 🎉";
  if (!process.env.OPENAI_API_KEY) return `Para registrar a prova, abra a missão no app: ${linkFor("journey", "")}`;
  let verdict: { mission: number; accepted: boolean; feedback: string };
  try {
    const list = options.map((o, i) => `${i}: ${o.title} (jornada: ${journeys?.find(j => j.id === o.journey_id)?.title ?? ""})`).join("\n");
    const content: Array<Record<string, unknown>> = [{ type: "input_text", text: `Missões em aberto:\n${list}\n\nProva enviada: ${text.slice(0, 800) || "(só a foto)"}` }];
    if (media) content.push({ type: "input_image", image_url: `data:${media.mime};base64,${media.bytes.toString("base64")}`, detail: "low" });
    const r = await ai().responses.create({
      model: "gpt-4.1-mini", store: false, max_output_tokens: 300,
      instructions: "Você é a MIKA. Escolha a missão (índice) a que a prova se refere; -1 se nenhuma. accepted=true só se a prova mostra de forma plausível que a missão foi feita; seja justa, sem exigir perfeição, mas recuse prova vazia ou sem relação. feedback: 1 a 2 frases carinhosas em português, dizendo o que ficou bom ou o que falta.",
      input: [{ role: "user", content }] as never,
      text: { format: { type: "json_schema", name: "mika_mission_proof", strict: true, schema: PROOF_SCHEMA as unknown as Record<string, unknown> } },
    });
    verdict = JSON.parse(r.output_text);
  } catch { return "Tive um probleminha para conferir a prova. Tente de novo em instantes."; }
  const mission = options[verdict.mission];
  if (!mission) return `${verdict.feedback.slice(0, 300)}\n\nNão encontrei a missão. Diga qual foi, por exemplo: "prova: corri 3 km hoje".`;
  if (!verdict.accepted) return `${verdict.feedback.slice(0, 300)}\n\nQuando tiver, mande de novo começando com "prova:". 💜`;

  // Lessons still need the saved MIKA assessment (same rule as the app and the database guard).
  const [{ data: policy }, { data: linkedLesson }] = await Promise.all([
    admin.from("myryra_journey_mission_assessment_policy").select("requires_assessment").eq("mission_id", mission.id).maybeSingle(),
    admin.from("mika_teacher_sessions").select("id").eq("mission_id", mission.id).eq("owner_id", ownerId).limit(1).maybeSingle(),
  ]);
  const requiresAssessment = EDUCATIONAL_MISSION.test(mission.title as string) || policy?.requires_assessment === true || Boolean(linkedLesson);
  if (requiresAssessment) return `${verdict.feedback.slice(0, 300)}\n\nEssa missão é uma aula: para contar, faça a avaliação rápida no app: https://www.myryra.com/journey#journey-trail`;
  if (!policy) {
    const { error } = await admin.rpc("myryra_initialize_mission_policy", { p_mission_id: mission.id, p_owner_id: ownerId, p_requires_assessment: false });
    if (error) return "Não consegui registrar agora. Conclua pelo app: https://www.myryra.com/journey#journey-trail";
  }
  const { data: done, error } = await admin.from("myryra_journey_missions").update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", mission.id).eq("status", mission.status as string).select("id").maybeSingle();
  if (error || !done) return "Não consegui registrar agora. Conclua pelo app: https://www.myryra.com/journey#journey-trail";
  return `✅ Missão provada: ${mission.title}\n${verdict.feedback.slice(0, 300)}\n\nVeja sua jornada: https://www.myryra.com/journey#journey-trail`;
}
