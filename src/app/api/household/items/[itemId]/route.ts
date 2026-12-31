import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError } from "@/lib/household/rules";

type Context = { params: Promise<{ itemId: string }> };

/** Ticks or unticks one item. */
export async function PATCH(request: Request, context: Context) {
  const { itemId } = await context.params;
  if (!uuidPattern.test(itemId)) return NextResponse.json({ error: "Item não encontrado." }, { status: 404, headers: noStore });
  const body = await readSmallJson(request);
  if (body instanceof NextResponse) return body;
  if (typeof body.done !== "boolean") return NextResponse.json({ error: "Diga se o item está feito." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_household_item_set", { p_item: itemId, p_done: body.done });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ done: body.done }, { headers: noStore });
}

export async function DELETE(_request: Request, context: Context) {
  const { itemId } = await context.params;
  if (!uuidPattern.test(itemId)) return NextResponse.json({ error: "Item não encontrado." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_household_item_delete", { p_item: itemId });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ deleted: true }, { headers: noStore });
}
