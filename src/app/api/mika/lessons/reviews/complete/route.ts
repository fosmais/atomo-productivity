import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";

/** Close a review, or move it to tomorrow when the user wants to try again. */
export async function POST(request: Request) {
  const body = await readSmallJson(request);
  if (body instanceof NextResponse) return body;
  if (typeof body.reviewId !== "string" || !uuidPattern.test(body.reviewId) || (body.retry !== undefined && typeof body.retry !== "boolean"))
    return NextResponse.json({ error: "Revisão inválida." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_complete_lesson_review", { p_review_id: body.reviewId, p_retry: body.retry === true });
  if (error) return NextResponse.json({ error: "Não foi possível registrar a revisão." }, { status: 503, headers: noStore });
  if (data !== true) return NextResponse.json({ error: "Revisão não encontrada ou já concluída." }, { status: 404, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
