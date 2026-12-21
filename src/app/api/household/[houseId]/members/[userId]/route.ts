import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError } from "@/lib/household/rules";

type Context = { params: Promise<{ houseId: string; userId: string }> };

/** Leave the house (yourself) or remove someone (only who created the house). */
export async function DELETE(_request: Request, context: Context) {
  const { houseId, userId } = await context.params;
  if (!uuidPattern.test(houseId) || !uuidPattern.test(userId)) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_household_remove", { p_household: houseId, p_user: userId });
  if (error?.code === "23514") return NextResponse.json({ error: "Quem criou a casa sai por último: remova as outras pessoas antes." }, { status: 409, headers: noStore });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ removed: true }, { headers: noStore });
}
