import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { noStore, readSmallJson } from "@/lib/supabase/route-auth";
import { bestDeal } from "@/lib/deals/engine";
import { DEAL, choicesOf, intIn, linkIn, text, whenPt } from "@/lib/deals/rules";
import { dealError, repliesOf, tellOwner, toAnswer } from "@/lib/deals/server";

// "Tá combinado" — the PUBLIC side of the link, without an account. Everyone sees the plan and how many answered;
// each person sees only their own conditions. The personal key travels in a header or body, never in the address.
type Context = { params: Promise<{ token: string }> };
const key = /^[0-9a-f]{32}$/;
const headers = { ...noStore, "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" };
const gone = () => NextResponse.json({ error: "Este combinado não está mais disponível." }, { status: 404, headers });
const fail = (code: string | undefined) => { const e = dealError(code); return NextResponse.json({ error: e.error }, { status: e.status, headers }); };

async function load(token: string) {
  if (!key.test(token)) return null;
  const { data } = await createSupabaseAdmin().from("myryra_deals").select("id,owner_id,from_name,title,place,note,options,min_people,cost_cents,reply_by,status,chosen,expires_at").eq("token", token).maybeSingle();
  return !data || data.status === "canceled" || Date.parse(String(data.expires_at)) < Date.now() ? null : data;
}

export async function GET(request: Request, context: Context) {
  const { token } = await context.params;
  const d = await load(token);
  if (!d) return gone();
  const secret = request.headers.get("x-reply-key");
  let replies;
  try { replies = (await repliesOf([d.id as string])).get(d.id as string) ?? []; } catch { return fail(undefined); }
  const me = secret && key.test(secret) ? replies.find(r => r.secret === secret) : undefined;
  const closed = d.status === "closed";
  return NextResponse.json({
    from: d.from_name, title: d.title, place: d.place, note: d.note, options: d.options, minPeople: d.min_people, costCents: d.cost_cents, replyBy: d.reply_by, status: d.status, answered: replies.length,
    chosen: closed ? d.chosen : null,
    going: closed ? [{ name: d.from_name, brings: null }, ...replies.filter(r => r.included).map(r => ({ name: r.name, brings: r.brings }))] : null,
    me: me ? { name: me.name, choices: me.choices, costOk: me.cost_ok, minPeople: me.min_people, brings: me.brings, included: me.included } : null,
  }, { headers });
}

export async function POST(request: Request, context: Context) {
  const { token } = await context.params;
  const body = await readSmallJson(request, 1024);
  if (body instanceof NextResponse) return body;
  const d = await load(token);
  if (!d) return gone();
  const name = text(body.name, DEAL.nameMax), brings = text(body.brings, DEAL.bringsMax), choices = choicesOf(body.choices, d.options.length);
  const min = body.minPeople == null ? null : intIn(body.minPeople, 2, DEAL.people);
  const secret = typeof body.key === "string" && key.test(body.key) ? body.key : null;
  if (!name || !choices || (body.minPeople != null && !min)) return NextResponse.json({ error: "Confira seu nome e as datas." }, { status: 400, headers });
  if (linkIn(name, brings)) return NextResponse.json({ error: "Por segurança, links não são aceitos aqui." }, { status: 400, headers });
  const hasCost = d.cost_cents !== null;
  const best = async () => { const rs = (await repliesOf([d.id as string])).get(d.id as string) ?? []; return bestDeal(d.options, d.min_people, rs.map(toAnswer), hasCost); };
  const before = d.status === "open" ? await best().catch(() => null) : null;
  const { data, error } = await createSupabaseAdmin().rpc("myryra_deal_reply", { p_token: token, p_secret: secret, p_name: name, p_choices: choices, p_cost_ok: body.costOk !== false, p_min: min, p_brings: brings });
  if (error || typeof data !== "string") return fail(error?.code);

  // Tell the owner that someone answered, without the name: a notice stays on the phone after the answer is deleted.
  const now = d.status === "open" ? await best().catch(() => null) : null;
  if (now && !before) await tellOwner(String(d.owner_id), String(d.id), `🎉 Já dá para fechar: ${d.title}`, `${now.people} pessoas podem ${whenPt(d.options[now.option - 1])}.`);
  else if (!secret) await tellOwner(String(d.owner_id), String(d.id), `Alguém respondeu: ${d.title}`, "Veja como está o combinado.");
  return NextResponse.json({ key: data }, { headers });
}

/** Deletes my own answer. */
export async function DELETE(request: Request, context: Context) {
  const { token } = await context.params;
  const secret = request.headers.get("x-reply-key");
  if (!secret || !key.test(secret)) return gone();
  const d = await load(token);
  if (!d) return gone();
  const { data, error } = await createSupabaseAdmin().rpc("myryra_deal_leave", { p_token: token, p_secret: secret });
  if (error) return fail(error.code);
  if (d.status === "closed" && data === true) await tellOwner(String(d.owner_id), String(d.id), `Alguém saiu: ${d.title}`, "Veja se o combinado continua de pé.");
  return NextResponse.json({ ok: true }, { headers });
}
