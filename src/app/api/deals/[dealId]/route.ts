import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { bestDeal } from "@/lib/deals/engine";
import { dealError, repliesOf, toAnswer } from "@/lib/deals/server";

type Context = { params: Promise<{ dealId: string }> };

/** Owner actions: close on the best date (always recalculated here), reopen, cancel, remove an answer. */
export async function POST(request: Request, context: Context) {
  const { dealId } = await context.params;
  if (!uuidPattern.test(dealId)) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const fail = (code: string | undefined) => { const e = dealError(code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); };

  if (body.action === "close") {
    // Read with the person's own session (RLS): only the owner finds the deal.
    const { data: d, error } = await auth.supabase.from("myryra_deals").select("id,options,min_people,cost_cents,version,status").eq("id", dealId).maybeSingle();
    if (error) return fail(undefined);
    if (!d || d.status !== "open") return fail("P0002");
    let best;
    try { best = bestDeal(d.options, d.min_people, ((await repliesOf([dealId])).get(dealId) ?? []).map(toAnswer), d.cost_cents !== null); } catch { return fail(undefined); }
    if (!best) return NextResponse.json({ error: "Ainda não há uma data que feche para o mínimo de pessoas." }, { status: 409, headers: noStore });
    // The person confirmed one date on the screen: if the best one changed meanwhile, show it before closing.
    if (body.option !== best.option) return fail("40001");
    const { error: closeError } = await createSupabaseAdmin().rpc("myryra_deal_close", { p_deal: dealId, p_owner: auth.user.id, p_version: d.version, p_option: best.option, p_included: best.included });
    return closeError ? fail(closeError.code) : NextResponse.json({ ok: true }, { headers: noStore });
  }

  const action = body.action === "cancel" || body.action === "reopen" || body.action === "remove" ? body.action : null;
  const replyId = typeof body.replyId === "string" && uuidPattern.test(body.replyId) ? body.replyId : null;
  if (!action || (action === "remove" && !replyId)) return NextResponse.json({ error: "Ação inválida." }, { status: 400, headers: noStore });
  const { error } = await auth.supabase.rpc("myryra_deal_owner", { p_deal: dealId, p_action: action, p_reply: replyId });
  if (error?.code === "55000") return NextResponse.json({ error: "Todas as datas já passaram. Crie um novo combinado." }, { status: 409, headers: noStore });
  return error ? fail(error.code) : NextResponse.json({ ok: true }, { headers: noStore });
}
