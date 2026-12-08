import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushToPerson } from "@/lib/push/notify-owner";

type Context = { params: Promise<{ id: string }> };

/** The partner sends a cheer to the journey owner (push). Only the accepted partner; once per day per pairing. */
export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const admin = createSupabaseAdmin();
  const { data: pair } = await admin.from("myryra_journey_buddies").select("id,owner_id,buddy_id,ended_at,accepted_at").eq("id", id).maybeSingle();
  if (!pair || pair.buddy_id !== auth.user.id || pair.ended_at || !pair.accepted_at) return NextResponse.json({ error: "Dupla não encontrada." }, { status: 404, headers: noStore });
  const today = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
  const { error: dup } = await admin.from("myryra_push_log").insert({ owner_id: pair.owner_id, kind: "cheer", ref: `${id}:${today}`.slice(0, 80) });
  if (dup) return NextResponse.json({ sent: false, reason: "Você já mandou uma força hoje. Amanhã tem mais! 💜" }, { headers: noStore });
  const name = typeof auth.user.user_metadata?.full_name === "string" ? auth.user.user_metadata.full_name.trim().split(/\s+/)[0].slice(0, 30) : "";
  const devices = await pushToPerson(pair.owner_id as string, {
    title: `💪 ${name || "Seu parceiro"} mandou uma força`, body: "Tem alguém torcendo por você. Bora fazer a próxima missão?", url: "/journey#journey-trail", tag: `cheer-${id}`,
  });
  return NextResponse.json({ sent: true, delivered: devices > 0 }, { headers: noStore });
}
