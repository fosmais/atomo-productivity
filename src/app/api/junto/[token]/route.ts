import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { noStore, readSmallJson } from "@/lib/supabase/route-auth";
import { pushToPerson } from "@/lib/push/notify-owner";
import { sendText, telegramConfigured } from "@/lib/telegram/bot";
import { CELEBRATION, hasLink, nameOf, replyOf } from "@/lib/together/rules";

// "Primeiro passo juntos" — the PUBLIC side of the link: whoever received it can see only what the
// person chose to share and reply without an account. Server-only writes (service role + DB limits).
type Context = { params: Promise<{ token: string }> };
const tokenPattern = /^[0-9a-f]{32}$/;
const headers = { ...noStore, "X-Robots-Tag": "noindex" };

async function load(token: string) {
  const { data } = await createSupabaseAdmin().from("myryra_together_steps")
    .select("id,owner_id,from_name,supporter_name,goal,step,due_on,share_goal,share_date,status,accepted_at,expires_at").eq("token", token).maybeSingle();
  if (!data || data.status === "canceled" || Date.parse(String(data.expires_at)) < Date.now()) return null;
  return data;
}

export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Link indisponível." }, { status: 404, headers });
  const s = await load(token);
  if (!s) return NextResponse.json({ error: "Link indisponível." }, { status: 404, headers });
  const { data: mine } = await createSupabaseAdmin().from("myryra_together_replies").select("kind,author_name,body,meet_at,created_at").eq("step_id", s.id).eq("hidden", false).order("created_at").limit(30);
  return NextResponse.json({
    from: s.from_name, supporter: s.supporter_name, step: s.step,
    goal: s.share_goal ? s.goal : null, dueOn: s.share_date ? s.due_on : null,
    status: s.status, accepted: Boolean(s.accepted_at), celebration: s.status === "done" ? CELEBRATION : null,
    replies: (mine ?? []).map(r => ({ kind: r.kind, name: r.author_name, body: r.body, meetAt: r.meet_at, at: r.created_at })),
  }, { headers });
}

export async function POST(request: Request, context: Context) {
  const { token } = await context.params;
  if (!tokenPattern.test(token)) return NextResponse.json({ error: "Link indisponível." }, { status: 404, headers });
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const kind = body.kind === "accept" || body.kind === "message" || body.kind === "meet" ? body.kind : null;
  const name = nameOf(body.name);
  const text = kind === "message" ? replyOf(body.body) : null;
  const meetAt = kind === "meet" && typeof body.meetAt === "string" && !Number.isNaN(Date.parse(body.meetAt)) ? new Date(body.meetAt).toISOString() : null;
  if (!kind || (kind === "message" && !text) || (kind === "meet" && !meetAt)) return NextResponse.json({ error: "Confira o que você escreveu." }, { status: 400, headers });
  if ((text && hasLink(text)) || (name && hasLink(name))) return NextResponse.json({ error: "Por segurança, mensagens com links não são aceitas." }, { status: 400, headers });
  const s = await load(token);
  if (!s) return NextResponse.json({ error: "Link indisponível." }, { status: 404, headers });
  const { data, error } = await createSupabaseAdmin().rpc("myryra_together_reply", { p_token: token, p_kind: kind, p_name: name, p_body: text, p_meet_at: meetAt });
  if (error?.code === "53400") return NextResponse.json({ error: "Muitas mensagens em pouco tempo. Tente daqui a pouco." }, { status: 429, headers });
  if (error?.code === "23514") return NextResponse.json({ error: "Este passo já foi concluído. 🎉" }, { status: 409, headers });
  if (error?.code === "P0002") return NextResponse.json({ error: "Link indisponível." }, { status: 404, headers });
  if (error) return NextResponse.json({ error: "Não foi possível enviar agora." }, { status: 503, headers });

  // Tell the owner right away (best effort): app notification and, if linked, Telegram.
  if (data === "ok") {
    const who = name ?? String(s.supporter_name);
    const title = kind === "accept" ? `💜 ${who} topou acompanhar seu passo` : kind === "meet" ? `📅 ${who} combinou um momento com você` : `💬 ${who} deixou uma mensagem`;
    const line = kind === "message" ? `“${text}”` : kind === "meet" ? new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(meetAt!)) : `Passo: ${s.step}`;
    try {
      await pushToPerson(String(s.owner_id), { title, body: line.slice(0, 160), url: "/juntos", tag: `juntos-${s.id}` });
      if (telegramConfigured()) {
        const { data: tg } = await createSupabaseAdmin().from("myryra_telegram_links").select("chat_id").eq("owner_id", s.owner_id).eq("reminders", true).maybeSingle();
        if (tg?.chat_id) await sendText(String(tg.chat_id), `${title}\n${line}`);
      }
    } catch { console.error("[junto] notify_failed"); }
  }
  return NextResponse.json({ ok: true, already: data === "already" }, { headers });
}
