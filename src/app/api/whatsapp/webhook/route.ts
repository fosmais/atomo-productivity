import { NextResponse, after } from "next/server";
import OpenAI from "openai";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { parseInbound, sendText, validSignature, whatsappConfigured, type Inbound } from "@/lib/whatsapp/cloud";
import { HELP, LINK_CODE, dueFromText, linkFor, quickIntent } from "@/lib/whatsapp/brain";

const DAILY_CAP = 40;
type Admin = ReturnType<typeof createSupabaseAdmin>;

/** Meta's one-time webhook check. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === expected) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("forbidden", { status: 403 });
}

/** Inbound messages. Signature checked on the raw body; answered after the 200 so Meta never retries for slowness. */
export async function POST(request: Request) {
  if (!whatsappConfigured()) return new Response("not configured", { status: 503 });
  const raw = await request.text();
  if (raw.length > 200_000 || !validSignature(raw, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET!)) {
    return new Response("invalid signature", { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const messages = parseInbound(payload).slice(0, 5);
  if (messages.length) after(async () => { for (const m of messages) await handle(m).catch(() => undefined); });
  return NextResponse.json({ ok: true });
}

async function handle(m: Inbound) {
  const admin = createSupabaseAdmin();
  const { data: link } = await admin.from("myryra_whatsapp_links").select("owner_id").eq("wa_id", m.from).maybeSingle();
  // Idempotency: Meta may deliver the same message more than once.
  const { error: dup } = await admin.from("myryra_whatsapp_messages").insert({ wa_message_id: m.id, wa_id: m.from, owner_id: link?.owner_id ?? null });
  if (dup) return;

  if (!link) {
    const code = m.text.replace(/\s+/g, " ").match(LINK_CODE)?.[1];
    if (code) {
      const { data: row } = await admin.from("myryra_whatsapp_link_codes").select("owner_id,expires_at").eq("code", code).maybeSingle();
      if (row && Date.parse(row.expires_at) > Date.now()) {
        await admin.from("myryra_whatsapp_links").delete().or(`wa_id.eq.${m.from},owner_id.eq.${row.owner_id}`);
        const { error } = await admin.from("myryra_whatsapp_links").insert({ owner_id: row.owner_id, wa_id: m.from });
        await admin.from("myryra_whatsapp_link_codes").delete().eq("owner_id", row.owner_id);
        await sendText(m.from, error ? "Não consegui conectar agora. Gere um novo código no app e tente de novo." : `Pronto, conectado! 💜\n\n${HELP}`);
        return;
      }
      await sendText(m.from, "Esse código expirou ou não existe. No app, abra Você → WhatsApp e gere um novo.");
      return;
    }
    await sendText(m.from, "Oi! Eu sou a MIKA, da MYRYRA ✦ Para conversar comigo aqui, abra o app em myryra.com → Você → *Conectar WhatsApp* e envie o código que aparecer.");
    return;
  }

  const ownerId = link.owner_id as string;
  const { count } = await admin.from("myryra_whatsapp_messages").select("wa_message_id", { count: "exact", head: true })
    .eq("wa_id", m.from).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) > DAILY_CAP) { if ((count ?? 0) === DAILY_CAP + 1) await sendText(m.from, "Chegamos ao limite de mensagens de hoje por aqui. Continue no app: https://www.myryra.com/hoje"); return; }

  const quick = quickIntent(m.text);
  if (quick?.kind === "help") { await sendText(m.from, HELP); return; }
  if (quick?.kind === "unlink") {
    await admin.from("myryra_whatsapp_links").delete().eq("owner_id", ownerId);
    await sendText(m.from, "WhatsApp desconectado da sua conta. Para voltar, gere um novo código no app.");
    return;
  }
  if (quick?.kind === "today") { await sendText(m.from, await todaySummary(admin, ownerId)); return; }
  if (quick?.kind === "task") { await sendText(m.from, await createTask(admin, ownerId, quick.title)); return; }
  await sendText(m.from, await askMika(admin, ownerId, m.text));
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

async function createTask(admin: Admin, ownerId: string, text: string) {
  const title = text.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!/[\p{L}\p{N}]/u.test(title)) return "Me diga o que anotar, por exemplo: *anotar pagar o IPVA amanhã*.";
  const due = dueFromText(title, Date.now());
  let { data: plan } = await admin.from("plans").select("id").eq("user_id", ownerId).eq("title", "Tarefas do WhatsApp").maybeSingle();
  if (!plan) ({ data: plan } = await admin.from("plans").insert({ user_id: ownerId, title: "Tarefas do WhatsApp" }).select("id").single());
  if (!plan) return "Não consegui anotar agora. Tente de novo em instantes.";
  const { error } = await admin.from("tasks").insert({ plan_id: plan.id, user_id: ownerId, title, priority: "Normal", due_date: due, completed: false });
  return error ? "Não consegui anotar agora. Tente de novo em instantes." : `✅ Anotado${due ? ` para ${due.slice(8, 10)}/${due.slice(5, 7)}` : ""}: ${title}\nEstá em Organiza → Tarefas.`;
}

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["reply", "route", "route_text", "task_title"],
  properties: {
    reply: { type: "string" },
    route: { type: "string", enum: ["none", "concierge", "lesson", "journey", "task"] },
    route_text: { type: "string" },
    task_title: { type: "string" },
  },
} as const;

async function askMika(admin: Admin, ownerId: string, text: string) {
  if (!process.env.OPENAI_API_KEY) return HELP;
  try {
    const ai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 15000, maxRetries: 0 });
    const res = await ai.responses.create({
      model: "gpt-4.1-mini", max_output_tokens: 400,
      instructions: [
        "Você é a MIKA, assistente da MYRYRA, respondendo pelo WhatsApp em português do Brasil, com calor humano e no máximo 3 frases curtas.",
        "Escolha route: 'concierge' para sair, comer, hotel, viagem, compromisso com lugar; 'lesson' para aprender/estudar algo; 'journey' para um sonho/meta de longo prazo; 'task' para anotar/lembrar algo; 'none' para o resto.",
        "route_text: o pedido resumido para abrir no app (ex.: 'jantar italiano sexta 20h'). task_title: só quando route='task'; senão vazio.",
        "Nunca invente que algo foi reservado, pago ou agendado. Não peça senha, documento ou dados de cartão. Não dê conselho médico, jurídico ou financeiro.",
      ].join("\n"),
      input: text.slice(0, 1000),
      text: { format: { type: "json_schema", name: "mika_whatsapp", strict: true, schema: SCHEMA as unknown as Record<string, unknown> } },
    });
    const out = JSON.parse(res.output_text) as { reply: string; route: string; route_text: string; task_title: string };
    const reply = String(out.reply ?? "").slice(0, 600);
    if (out.route === "task" && out.task_title) return await createTask(admin, ownerId, out.task_title);
    if (out.route === "concierge" || out.route === "lesson" || out.route === "journey") {
      const label = out.route === "concierge" ? "Ver o plano com lugares e agenda" : out.route === "lesson" ? "Começar a aula" : "Montar meu plano";
      return `${reply}\n\n👉 ${label}: ${linkFor(out.route, out.route_text || text)}`;
    }
    return reply || HELP;
  } catch {
    return "Tive um probleminha agora. Tente de novo em instantes ou abra o app: https://www.myryra.com/hoje";
  }
}
