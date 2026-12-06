import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { loadYearReview, reviewYearFromQuery } from "@/lib/journey/year-review-data";

// Retrospectiva MYRYRA: read-only, owner-only, computed from the caller's own rows.
export async function GET(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const year = reviewYearFromQuery(new URL(request.url).searchParams.get("ano"));
  const review = await loadYearReview(auth.supabase, auth.user.id, year);
  if (!review) return NextResponse.json({ error: "Retrospectiva indisponível agora." }, { status: 503, headers: noStore });
  return NextResponse.json({ review }, { headers: noStore });
}
