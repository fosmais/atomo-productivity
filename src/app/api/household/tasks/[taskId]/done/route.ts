import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError, todaySP } from "@/lib/household/rules";

type Context = { params: Promise<{ taskId: string }> };

/** Marks a task as done (goes to the history); a repeating one comes back with the next date. */
export async function POST(_request: Request, context: Context) {
  const { taskId } = await context.params;
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_task_done", { p_task: taskId, p_today: todaySP() });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ result: data }, { headers: noStore });
}
