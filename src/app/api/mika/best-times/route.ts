import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { bestSlots, describe, nextFreeSlot } from "@/lib/rhythm/best-times";

/** Read-only: the person's best times (from completed missions, last 90 days) and the next free one. */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { supabase, user } = auth;
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const { data: journeys } = await supabase.from("myryra_journeys").select("id,title").eq("owner_id", user.id).eq("status", "active").limit(20);
  const ids = (journeys ?? []).map(j => j.id);
  if (!ids.length) return NextResponse.json({ enough: false, samples: 0 }, { headers: noStore });
  const [{ data: done }, { data: pending }, { data: events }] = await Promise.all([
    supabase.from("myryra_journey_missions").select("completed_at").in("journey_id", ids).eq("status", "completed").gte("completed_at", since).limit(500),
    supabase.from("myryra_journey_missions").select("journey_id,title,created_at").in("journey_id", ids).neq("status", "completed").order("created_at").limit(1),
    supabase.from("events").select("starts_at,ends_at").eq("user_id", user.id).is("deleted_at", null).gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 15 * 86_400_000).toISOString()).limit(500),
  ]);
  const result = bestSlots((done ?? []).map(d => d.completed_at as string).filter(Boolean));
  if (!result.enough) return NextResponse.json({ enough: false, samples: result.samples }, { headers: noStore });
  const busy = (events ?? []).map(e => ({ start: Date.parse(e.starts_at as string), end: Date.parse(e.ends_at as string) }));
  const next = pending?.[0];
  return NextResponse.json({
    enough: true, samples: result.samples, label: describe(result.slots), slots: result.slots,
    nextSlot: nextFreeSlot(result.slots, busy, Date.now()),
    nextMission: next ? { title: next.title, journey: journeys?.find(j => j.id === next.journey_id)?.title ?? "" } : null,
  }, { headers: noStore });
}
