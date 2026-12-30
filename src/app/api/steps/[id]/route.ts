import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { isStepAction, validStepToken } from "@/lib/steps/rules";

/** "Já fiz", "Em 1 hora", "Amanhã": by the owner signed in, or with the link sent in the reminder (this step only). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request);
  if (body instanceof NextResponse) return body;
  if (!isStepAction(body.action)) return NextResponse.json({ error: "Ação inválida." }, { status: 422, headers: noStore });
  if (!validStepToken(id, body.t, process.env.PUSH_CRON_SECRET ?? "")) {
    const auth = await requireUser();
    if ("response" in auth) return auth.response;
    const { data } = await auth.supabase.from("myryra_steps").select("id").eq("id", id).eq("owner_id", auth.user.id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  }
  const { data, error } = await createSupabaseAdmin().rpc("myryra_step_act", { p_id: id, p_action: body.action });
  if (error) return NextResponse.json({ error: error.message === "ALREADY_DONE" ? "Você já marcou como feito." : "Não foi possível salvar agora." }, { status: error.message === "ALREADY_DONE" ? 409 : 503, headers: noStore });
  const row = (data as { title: string; starts_at: string; status: string }[] | null)?.[0];
  return row ? NextResponse.json({ title: row.title, startsAt: row.starts_at, status: row.status }, { headers: noStore }) : NextResponse.json({ error: "Este compromisso não existe mais." }, { status: 404, headers: noStore });
}
