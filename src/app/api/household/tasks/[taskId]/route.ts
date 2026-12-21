import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError } from "@/lib/household/rules";

type Context = { params: Promise<{ taskId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { taskId } = await context.params;
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_household_task_delete", { p_task: taskId });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ deleted: true }, { headers: noStore });
}
