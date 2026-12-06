import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

// Dupla de meta (E4) — partner side: journeys I follow, verified counters only.
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_buddy_following");
  if (error) return NextResponse.json({ error: "Acompanhamentos indisponíveis." }, { status: 503, headers: noStore });
  return NextResponse.json({ following: Array.isArray(data) ? data : [] }, { headers: noStore });
}
