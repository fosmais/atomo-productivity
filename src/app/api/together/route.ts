import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { dueOf, goalOf, inviteText, messageOf, nameOf, stepOf, togetherLink, whatsappUrl, wishOf } from "@/lib/together/rules";

/** My "first steps together" with the replies they got (hidden ones left out). */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase } = auth;
  const { data: steps, error } = await supabase.from("myryra_together_steps")
    .select("id,token,supporter_name,goal,step,due_on,share_goal,share_date,invite_message,status,accepted_at,done_at,created_at,expires_at")
    .neq("status", "canceled").order("created_at", { ascending: false }).limit(20);
  if (error) return NextResponse.json({ error: "Indisponível agora." }, { status: 503, headers: noStore });
  const ids = (steps ?? []).map(s => s.id as string);
  const { data: replies } = ids.length
    ? await supabase.from("myryra_together_replies").select("id,step_id,kind,author_name,body,meet_at,created_at").in("step_id", ids).eq("hidden", false).order("created_at")
    : { data: [] };
  return NextResponse.json({
    steps: (steps ?? []).map(s => ({
      id: s.id, supporter: s.supporter_name, goal: s.goal, step: s.step, dueOn: s.due_on, status: s.status,
      acceptedAt: s.accepted_at, doneAt: s.done_at, expired: Date.parse(String(s.expires_at)) < Date.now(),
      link: togetherLink(String(s.token)), whatsapp: whatsappUrl(String(s.invite_message), togetherLink(String(s.token))),
      replies: (replies ?? []).filter(r => r.step_id === s.id).map(r => ({ id: r.id, kind: r.kind, name: r.author_name, body: r.body, meetAt: r.meet_at, at: r.created_at })),
    })),
  }, { headers: noStore });
}

/** Creates the step and the invitation (only what the person chose to share goes into it). */
export async function POST(request: Request) {
  const body = await readSmallJson(request, 4096);
  if (body instanceof NextResponse) return body;
  const from = nameOf(body.fromName), supporter = nameOf(body.supporterName), wish = wishOf(body.wish), goal = goalOf(body.goal), step = stepOf(body.step), dueOn = dueOf(body.dueOn);
  if (!from || !supporter) return NextResponse.json({ error: "Diga o seu nome e o de quem vai acompanhar." }, { status: 400, headers: noStore });
  if (!wish || !goal || !step) return NextResponse.json({ error: "Confira o objetivo e o primeiro passo." }, { status: 400, headers: noStore });
  if (!dueOn) return NextResponse.json({ error: "Escolha uma data entre hoje e os próximos 30 dias." }, { status: 400, headers: noStore });
  const shareGoal = body.shareGoal !== false, shareDate = body.shareDate !== false;
  const message = messageOf(body.message) ?? inviteText({ goal, step, dueOn, shareGoal, shareDate });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_together_create", {
    p_from: from, p_supporter: supporter, p_wish: wish, p_goal: goal, p_step: step, p_due: dueOn, p_share_goal: shareGoal, p_share_date: shareDate, p_message: message,
  });
  if (error?.code === "23514") return NextResponse.json({ error: "Você já tem 5 passos em andamento. Conclua um antes de começar outro." }, { status: 409, headers: noStore });
  if (error || typeof data !== "string") return NextResponse.json({ error: "Não foi possível criar agora. Tente de novo em instantes." }, { status: 503, headers: noStore });
  return NextResponse.json({ link: togetherLink(data), whatsapp: whatsappUrl(message, togetherLink(data)), message }, { headers: noStore });
}
