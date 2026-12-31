import { NextResponse, after } from "next/server";
import { createHmac } from "node:crypto";
import OpenAI from "openai";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { ackReply, detectN1, n1Reply, replySubject, shouldIgnore, validSvix } from "@/lib/support/inbound";

const FROM = "MIKA · Suporte MYRYRA <support@myryra.com>";
const PER_SENDER_PER_DAY = 3;
type Received = { from?: string; subject?: string; text?: string; headers?: Record<string, string>; message_id?: string; authentication?: { dmarc?: string; spf?: string; dkim?: string } };

/** Resend inbound (email.received): MIKA answers level-1 support e-mails and hands the rest to a person. */
export async function POST(request: Request) {
  const secret = process.env.RESEND_INBOUND_WEBHOOK_SECRET;
  if (!secret || !process.env.RESEND_API_KEY || process.env.SUPPORT_EMAIL_AUTOREPLY !== "on") return new Response("disabled", { status: 503 });
  const raw = await request.text();
  if (raw.length > 100_000 || !validSvix(raw, { id: request.headers.get("svix-id"), timestamp: request.headers.get("svix-timestamp"), signature: request.headers.get("svix-signature") }, secret, Date.now())) {
    return new Response("invalid signature", { status: 401 });
  }
  let event: { type?: string; data?: { email_id?: string } };
  try { event = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const emailId = event.data?.email_id;
  if (event.type !== "email.received" || typeof emailId !== "string" || !/^[\w-]{4,200}$/.test(emailId)) return NextResponse.json({ ignored: true });
  after(() => handle(emailId, secret).catch(() => undefined));
  return NextResponse.json({ ok: true });
}

async function handle(emailId: string, pepper: string) {
  const res = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return;
  const mail = await res.json() as Received;
  const fromRaw = String(mail.from ?? "");
  const address = (fromRaw.match(/<([^>]+)>/)?.[1] ?? fromRaw).trim().toLowerCase();
  const name = fromRaw.includes("<") ? fromRaw.split("<")[0].replace(/["']/g, "").trim() || null : null;
  if (shouldIgnore(address, mail.headers ?? {})) return;

  const admin = createSupabaseAdmin();
  const senderHash = createHmac("sha256", pepper).update(address).digest("hex");
  const subject = String(mail.subject ?? "");
  const text = String(mail.text ?? "").slice(0, 6000);
  // Only answer automatically when the sender's domain authenticates (DMARC/SPF/DKIM): forged senders get nothing.
  const authed = [mail.authentication?.dmarc, mail.authentication?.spf, mail.authentication?.dkim].some(v => String(v ?? "").toLowerCase() === "pass");
  let intent = detectN1(subject, text) ?? "how_to";
  const { error: dup } = await admin.from("myryra_support_email_log").insert({ email_id: emailId, sender_hash: senderHash, intent });
  if (dup) return;
  const { count } = await admin.from("myryra_support_email_log").select("email_id", { count: "exact", head: true })
    .eq("sender_hash", senderHash).eq("auto_replied", true).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());

  let reply: string | null = null, human = true;
  if (authed && (count ?? 0) < PER_SENDER_PER_DAY) {
    if (intent !== "how_to") ({ text: reply, human } = n1Reply(intent, name));
    else {
      const ai = await howTo(subject, text, name);
      if (ai) { reply = ai; human = false; } else { reply = ackReply(name); intent = "how_to"; }
    }
  }
  if (reply) {
    const ref = mail.message_id && /^<[^<>\s]{3,300}>$/.test(mail.message_id) ? mail.message_id : null;
    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [address], subject: replySubject(subject), text: reply, ...(ref ? { headers: { "In-Reply-To": ref, References: ref, "Auto-Submitted": "auto-replied" } } : { headers: { "Auto-Submitted": "auto-replied" } }) }),
      signal: AbortSignal.timeout(10_000),
    }).then(r => r.ok).catch(() => false);
    await admin.from("myryra_support_email_log").update({ auto_replied: sent }).eq("email_id", emailId);
  }
  if (human) {
    const to = process.env.SUPPORT_HUMAN_EMAIL;
    if (to && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
      await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: FROM, to: [to], reply_to: address, subject: `[Precisa de humano] ${subject}`.slice(0, 180),
          text: `De: ${fromRaw}\nAssunto: ${subject}\nTipo: ${intent}\nMIKA respondeu automaticamente: ${reply ? "sim" : "não"}${authed ? "" : " (remetente não autenticado)"}\n\n---\n${text}` }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => undefined);
      await admin.from("myryra_support_email_log").update({ sent_to_human: true }).eq("email_id", emailId);
    }
  }
}

const SCHEMA = { type: "object", additionalProperties: false, required: ["confident", "reply"], properties: { confident: { type: "boolean" }, reply: { type: "string" } } };

/** "How do I ...?" questions about the product. Anything else (bugs, complaints, account problems) → human. */
async function howTo(subject: string, text: string, name: string | null) {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const ai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 15000, maxRetries: 0 });
    const r = await ai.responses.create({
      model: "gpt-4.1-mini", store: false, max_output_tokens: 500,
      instructions: [
        "Você é a MIKA, do suporte da MYRYRA (app em https://www.myryra.com). Responda e-mails em português do Brasil, com calor humano, em até 6 frases.",
        "A MYRYRA tem: Você (/hoje: dia, atalhos e prateleiras), Planeja (/journey: sonhos viram jornadas com missões), Ensina (/mika-professora: aulas com a MIKA, revisões em 1, 3 e 7 dias, áudio), Organiza (/dashboard: tarefas, agenda, minha conta; link para ver a agenda no Google/iPhone em Organiza → Agenda), Resolve (/resolve: Concierge para jantar, hotel e viagem completa; nada é reservado ou pago automaticamente).",
        "Planos em /planos: grátis (10 conversas com a MIKA por dia), Pro R$ 29,90/mês e Premium R$ 49,90/mês. Convite em /convidar: 1 mês de Pro por amigo que assinar o Pro ou o Premium. Notificações: Você → Avisos. Excluir conta: /excluir-conta.",
        "confident=true SOMENTE se a pergunta for de 'como usar' algo listado acima e você puder responder com certeza. Para defeito, erro, reclamação, cobrança específica, conta bloqueada, dados pessoais, parceria, imprensa ou qualquer dúvida: confident=false e reply vazio.",
        "Nunca peça senha, código ou dados de cartão. Nunca prometa reembolso, prazo ou exceção. Não invente recursos.",
        `Assine como "MIKA ✦ Suporte MYRYRA". ${name ? `Cumprimente ${name.split(/\s+/)[0].slice(0, 30)}.` : ""}`,
      ].join("\n"),
      input: `Assunto: ${subject.slice(0, 200)}\n\n${text.slice(0, 3000)}`,
      text: { format: { type: "json_schema", name: "mika_support_email", strict: true, schema: SCHEMA as unknown as Record<string, unknown> } },
    });
    const out = JSON.parse(r.output_text) as { confident: boolean; reply: string };
    return out.confident && out.reply.trim().length > 20 ? `${out.reply.trim().slice(0, 2500)}\n\nSe isso não resolver, é só responder este e-mail que uma pessoa da nossa equipe continua com você.\nA MYRYRA nunca pede senha, código de verificação ou dados de cartão por e-mail.` : null;
  } catch { return null; }
}
