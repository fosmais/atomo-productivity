import { NextResponse } from "next/server";
import { movedReminders, parseChangeRequest } from "@/lib/mika-chat/agenda-changes";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });

/**
 * One confirmed change to one of the person's own commitments. The event is written with the person's
 * own session (RLS). Reminders are moved by the server: the database allows a single reminder per lead
 * time, so recreating it from the browser would fail and the notice would stay at the old time.
 */
export async function POST(request: Request) {
  const body = await readSmallJson(request, 1500);
  if (body instanceof NextResponse) return body;
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const req = parseChangeRequest(body, Date.now());
  if ("error" in req) return fail(req.error, 400);

  const { data: event, error } = await auth.supabase.from("events").select("id,starts_at,ends_at").eq("id", req.id).eq("user_id", auth.user.id).is("deleted_at", null).maybeSingle();
  if (error) return fail("Não foi possível abrir a agenda agora.", 503);
  if (!event) return fail("Esse compromisso não está mais na sua agenda.", 404);
  if (Date.parse(event.starts_at) !== Date.parse(req.startsAt)) return fail("Esse compromisso mudou em outro lugar. Peça de novo para a MIKA.", 409);

  const patch = req.action === "cancel" ? { deleted_at: new Date().toISOString() }
    : req.action === "rename" ? { title: req.title }
    : { starts_at: new Date(req.start!).toISOString(), ends_at: new Date(req.start! + Math.max(Date.parse(event.ends_at) - Date.parse(event.starts_at), 60_000)).toISOString() };
  const { data: saved, error: saveError } = await auth.supabase.from("events").update(patch).eq("id", req.id).eq("user_id", auth.user.id).eq("starts_at", event.starts_at).is("deleted_at", null).select("id");
  if (saveError?.code === "23P01") return fail("Já existe um compromisso que ocupa esse horário.", 409);
  if (saveError) return fail("Não foi possível mudar o compromisso agora.", 503);
  if (!saved?.length) return fail("Esse compromisso mudou em outro lugar. Peça de novo para a MIKA.", 409);
  if (req.action === "rename") return NextResponse.json({ ok: true, reminder: "kept" }, { headers: noStore });

  // From here the change is saved: a reminder problem is reported, never undone silently.
  try {
    const admin = createSupabaseAdmin();
    const { data: rows, error: readError } = await admin.from("event_reminders").select("id,minutes_before,status").eq("event_id", req.id).eq("user_id", auth.user.id);
    if (readError) throw readError;
    const updates = req.action === "cancel" ? (rows ?? []).filter(r => r.status === "pending").map(r => ({ id: r.id as string, status: "cancelled" as const, remind_at: null })) : movedReminders(rows ?? [], req.start!, Date.now());
    for (const u of updates) {
      const { error: e } = await admin.from("event_reminders").update(u.remind_at ? { status: u.status, remind_at: u.remind_at, sent_at: null } : { status: u.status }).eq("id", u.id).eq("user_id", auth.user.id);
      if (e) throw e;
    }
    return NextResponse.json({ ok: true, reminder: updates.some(u => u.status === "pending") ? "moved" : "none" }, { headers: noStore });
  } catch {
    console.error("[agenda-change] reminder_failed", { action: req.action });
    return NextResponse.json({ ok: true, reminder: "failed" }, { headers: noStore });
  }
}
