import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError, detailsOf, dueOf, itemsOf, repeatOf, taskTitle } from "@/lib/household/rules";

type Context = { params: Promise<{ houseId: string }> };

/** Create (no taskId) or edit a task: title, who is responsible (a member or nobody), date, repetition, details and new list items. */
export async function POST(request: Request, context: Context) {
  const { houseId } = await context.params;
  if (!uuidPattern.test(houseId)) return NextResponse.json({ error: "Casa não encontrada." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request, 16_000);
  if (body instanceof NextResponse) return body;
  const title = taskTitle(body.title);
  if (!title) return NextResponse.json({ error: "Escreva a tarefa (até 120 letras)." }, { status: 400, headers: noStore });
  const taskId = typeof body.taskId === "string" && uuidPattern.test(body.taskId) ? body.taskId : null;
  const assigneeId = typeof body.assigneeId === "string" && uuidPattern.test(body.assigneeId) ? body.assigneeId : null;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_task_save_full", {
    p_household: houseId, p_task: taskId, p_title: title, p_assignee: assigneeId, p_due: dueOf(body.dueOn), p_repeat: repeatOf(body.repeat),
    p_details: detailsOf(body.details), p_items: itemsOf(body.items),
  });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ id: data }, { headers: noStore });
}
