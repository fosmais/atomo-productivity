import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";

type Context = { params: Promise<{ stepId: string }> };

/** Owner actions: done (celebration for both), cancel, hide a reply. */
export async function POST(request: Request, context: Context) {
  const { stepId } = await context.params;
  if (!uuidPattern.test(stepId)) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request, 256);
  if (body instanceof NextResponse) return body;
  const action = body.action === "done" || body.action === "cancel" || body.action === "hide" ? body.action : null;
  const replyId = typeof body.replyId === "number" && Number.isSafeInteger(body.replyId) ? body.replyId : null;
  if (!action || (action === "hide" && !replyId)) return NextResponse.json({ error: "Ação inválida." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_together_owner", { p_step: stepId, p_action: action, p_reply: replyId });
  if (error?.code === "P0002") return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  if (error) return NextResponse.json({ error: "Não foi possível agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ result: data }, { headers: noStore });
}
