import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { dbError, inviteLink } from "@/lib/household/rules";

type Context = { params: Promise<{ houseId: string }> };

/** Any member gets an invite link for the whole group: 7 days, up to 8 people in the house. */
export async function POST(_request: Request, context: Context) {
  const { houseId } = await context.params;
  if (!uuidPattern.test(houseId)) return NextResponse.json({ error: "Casa não encontrada." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_household_invite", { p_household: houseId });
  if (error || typeof data !== "string") { const e = dbError(error?.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ link: inviteLink(data), expiresInDays: 7 }, { headers: noStore });
}

/** Turn links off: all of them for who created the house, only their own for anyone else. */
export async function DELETE(_request: Request, context: Context) {
  const { houseId } = await context.params;
  if (!uuidPattern.test(houseId)) return NextResponse.json({ error: "Casa não encontrada." }, { status: 404, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_household_invite_revoke", { p_household: houseId });
  if (error) { const e = dbError(error.code); return NextResponse.json({ error: e.error }, { status: e.status, headers: noStore }); }
  return NextResponse.json({ revoked: true }, { headers: noStore });
}
