import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError, itemsOf } from "@/lib/household/rules";

type Context = { params: Promise<{ taskId: string }> };

/** Adds one or more items to the list of a task. */
export async function POST(request: Request, context: Context) {
  const { taskId } = await context.params;
  if (!uuidPattern.test(taskId)) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request, 16_000);
  if (body instanceof NextResponse) return body;
  const items = itemsOf(body.items);
  if (!items.length) return NextResponse.json({ error: "Escreva o item (até 120 letras)." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_items_add", { p_task: taskId, p_texts: items });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ added: data }, { headers: noStore });
}
