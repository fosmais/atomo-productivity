import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { bestDeal, dealHint } from "@/lib/deals/engine";
import { DEAL, datesOf, intIn, linkIn, text } from "@/lib/deals/rules";
import { dealError, repliesOf, toAnswer } from "@/lib/deals/server";

/** My deals: names, what each brings and the best date so far. Never dates, price or minimum of one person. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_deals")
    .select("id,token,from_name,title,place,note,options,min_people,cost_cents,reply_by,status,chosen,expires_at")
    .neq("status", "canceled").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(20);
  if (error) return NextResponse.json({ error: "Combinados indisponíveis agora." }, { status: 503, headers: noStore });
  try {
    const replies = await repliesOf((data ?? []).map(d => d.id as string));
    return NextResponse.json({
      deals: (data ?? []).map(d => {
        const rs = replies.get(d.id as string) ?? [], answers = rs.map(toAnswer), hasCost = d.cost_cents !== null;
        const best = d.status === "open" ? bestDeal(d.options, d.min_people, answers, hasCost) : null;
        return {
          id: d.id, token: d.token, from: d.from_name, title: d.title, place: d.place, note: d.note, options: d.options, minPeople: d.min_people, costCents: d.cost_cents, replyBy: d.reply_by, status: d.status,
          chosen: d.chosen, best: best && { option: best.option, people: best.people }, hint: d.status === "open" ? dealHint(d.options, d.min_people, answers, hasCost) : null,
          people: rs.map(r => ({ id: r.id, name: r.name, brings: d.status === "closed" && !r.included ? null : r.brings, included: r.included })),
        };
      }),
    }, { headers: noStore });
  } catch { return NextResponse.json({ error: "Combinados indisponíveis agora." }, { status: 503, headers: noStore }); }
}

export async function POST(request: Request) {
  const body = await readSmallJson(request, 4096);
  if (body instanceof NextResponse) return body;
  const from = text(body.from, DEAL.nameMax), title = text(body.title, DEAL.titleMax, 3), place = text(body.place, DEAL.placeMax), note = text(body.note, DEAL.noteMax);
  const options = datesOf(body.options), min = intIn(body.minPeople, 2, DEAL.people), cost = body.costCents == null ? null : intIn(body.costCents, 1, 10_000_000);
  const replyBy = typeof body.replyBy === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.replyBy) ? body.replyBy : null;
  const bad = (error: string) => NextResponse.json({ error }, { status: 400, headers: noStore });
  if (!from || !title) return bad("Diga seu nome e o que vocês vão fazer.");
  if (!options) return bad("Escolha de 1 a 5 datas no futuro.");
  if (!min) return bad("O mínimo vai de 2 a 20 pessoas, contando você.");
  if (body.costCents != null && !cost) return bad("Confira o valor por pessoa.");
  if (!replyBy) return bad("Escolha até quando o grupo pode responder.");
  if (linkIn(from, title, place, note)) return bad("Por segurança, links não são aceitos aqui.");
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_deal_create", { p_from: from, p_title: title, p_place: place, p_note: note, p_options: options, p_min: min, p_cost: cost, p_reply_by: replyBy });
  if (error) {
    if (error.code === "22023") return bad("Confira as datas: a resposta precisa vir antes da última data.");
    const e = dealError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore });
  }
  return NextResponse.json({ token: data }, { headers: noStore });
}
