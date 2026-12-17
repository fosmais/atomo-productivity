import { NextResponse } from "next/server";
import { requireUser, noStore } from "@/lib/supabase/route-auth";
import { hasUnlimitedAccess } from "@/lib/billing/owner-access";
import { paddleChecks } from "@/lib/billing/paddle";

/** Owner-only diagnostic: which Paddle settings pass. Booleans only, never a value. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!(await hasUnlimitedAccess(auth.user.id))) return NextResponse.json({ error: "Não encontrado." }, { status: 404, headers: noStore });
  return NextResponse.json(paddleChecks(), { headers: noStore });
}
