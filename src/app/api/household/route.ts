import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { dbError, houseName, personName } from "@/lib/household/rules";

/** Casa compartilhada: my houses with people, open tasks and the last 40 completions (RLS: members only). */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const { data: houses, error } = await supabase.from("myryra_households").select("id,name,owner_id,created_at").order("created_at");
  if (error) return NextResponse.json({ error: "Casa indisponível agora." }, { status: 503, headers: noStore });
  const ids = (houses ?? []).map(h => h.id as string);
  if (!ids.length) return NextResponse.json({ me: user.id, houses: [] }, { headers: noStore });
  const [members, tasks, log] = await Promise.all([
    supabase.from("myryra_household_members").select("household_id,user_id,display_name,role,joined_at").in("household_id", ids).order("joined_at"),
    supabase.from("myryra_household_tasks").select("id,household_id,title,details,assignee_id,due_on,repeat,status,updated_at,items:myryra_household_task_items(id,text,done,done_by,position)").in("household_id", ids).eq("status", "open").order("due_on", { ascending: true, nullsFirst: false }).limit(600),
    supabase.from("myryra_household_task_log").select("id,household_id,title,user_id,done_at").in("household_id", ids).order("done_at", { ascending: false }).limit(40 * ids.length),
  ]);
  if (members.error || tasks.error || log.error) return NextResponse.json({ error: "Casa indisponível agora." }, { status: 503, headers: noStore });
  return NextResponse.json({
    me: user.id,
    houses: (houses ?? []).map(h => ({
      id: h.id, name: h.name, isOwner: h.owner_id === user.id,
      members: (members.data ?? []).filter(m => m.household_id === h.id).map(m => ({ userId: m.user_id, name: m.display_name, role: m.role })),
      tasks: (tasks.data ?? []).filter(t => t.household_id === h.id).map(t => ({ id: t.id, title: t.title, assigneeId: t.assignee_id, dueOn: t.due_on, repeat: t.repeat, details: t.details,
        items: [...(t.items ?? [])].sort((a, b) => a.position - b.position).map(i => ({ id: i.id, text: i.text, done: i.done, doneBy: i.done_by })) })),
      log: (log.data ?? []).filter(l => l.household_id === h.id).slice(0, 40).map(l => ({ id: l.id, title: l.title, userId: l.user_id, doneAt: l.done_at })),
    })),
  }, { headers: noStore });
}

/** Creates a house; the creator is its owner. */
export async function POST(request: Request) {
  const body = await readSmallJson(request, 512);
  if (body instanceof NextResponse) return body;
  const name = houseName(body.name), me = personName(body.displayName);
  if (!name || !me) return NextResponse.json({ error: "Dê um nome à casa (2 a 40 letras) e diga como quer ser chamado." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_create", { p_name: name, p_display_name: me });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ id: data }, { headers: noStore });
}
