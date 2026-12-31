import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { agendaText, type AgendaRange } from "@/lib/mika-chat/agenda-query";

/** Reads the person's agenda for the days asked. A failed read is never told as "nothing there". */
export async function agendaView(db: SupabaseClient, ownerId: string, r: AgendaRange): Promise<string> {
  const now = new Date(), from = `${r.from}T00:00:00-03:00`, to = new Date(Date.parse(`${r.to}T00:00:00-03:00`) + 86_400_000).toISOString();
  const [events, tasks, lessons, next] = await Promise.all([
    db.from("events").select("title,starts_at,teacher_session_id").eq("user_id", ownerId).is("deleted_at", null).gte("starts_at", new Date(from).toISOString()).lt("starts_at", to).order("starts_at").limit(60),
    db.from("tasks").select("title,due_date").eq("user_id", ownerId).is("deleted_at", null).eq("completed", false).gte("due_date", r.from).lte("due_date", r.to).order("due_date").limit(60),
    db.from("mika_teacher_sessions").select("id,topic,scheduled_at").eq("owner_id", ownerId).gte("scheduled_at", new Date(from).toISOString()).lt("scheduled_at", to).order("scheduled_at").limit(20),
    db.from("events").select("title,starts_at").eq("user_id", ownerId).is("deleted_at", null).gt("starts_at", now.toISOString()).order("starts_at").limit(1),
  ]);
  if (events.error || tasks.error || lessons.error) return "Não consegui abrir sua agenda agora. Tente de novo em instantes ou veja no app: https://www.myryra.com/dashboard";
  const inAgenda = new Set((events.data ?? []).map(e => e.teacher_session_id).filter(Boolean));
  const n = next.data?.[0];
  return agendaText(r, {
    events: [...(events.data ?? []).map(e => ({ title: String(e.title), startsAt: String(e.starts_at) })),
      ...(lessons.data ?? []).filter(l => !inAgenda.has(l.id)).map(l => ({ title: `Aula: ${l.topic}`, startsAt: String(l.scheduled_at) }))],
    tasks: (tasks.data ?? []).map(t => ({ title: String(t.title), due: String(t.due_date) })),
    next: n ? { title: String(n.title), startsAt: String(n.starts_at) } : null,
  }, now.getTime());
}
