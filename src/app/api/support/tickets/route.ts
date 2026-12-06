import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";

// Tickets created by the user (after confirming MIKA's draft). Insert runs with the user's
// session: RLS only allows their own rows with status 'open'.
const MAX_TICKETS_PER_DAY = 5;

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("support_tickets")
    .select("id,subject,status,updated_at").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(5);
  if (error) return NextResponse.json({ authenticated: true, tickets: [] }, { headers: noStore });
  return NextResponse.json({ authenticated: true, tickets: data ?? [] }, { headers: noStore });
}

export async function POST(request: Request) {
  const body = await readSmallJson(request, 4000);
  if (body instanceof NextResponse) return body;
  const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 160) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1500) : "";
  const category = body.category === "billing" ? "billing" : "general";
  if (subject.length < 3 || message.length < 10)
    return NextResponse.json({ error: "Descreva o assunto e o problema (pelo menos 10 caracteres)." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await auth.supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id).gte("created_at", since);
  if ((count ?? 0) >= MAX_TICKETS_PER_DAY)
    return NextResponse.json({ error: "Você já abriu vários chamados hoje. Nosso time vai responder os que estão abertos." }, { status: 429, headers: noStore });
  const { data, error } = await auth.supabase.from("support_tickets")
    .insert({ user_id: auth.user.id, subject, message, category, status: "open", priority: category === "billing" ? "high" : "normal" })
    .select("id").single();
  if (error || !data) return NextResponse.json({ error: "Não foi possível abrir o chamado agora. Escreva para support@myryra.com." }, { status: 503, headers: noStore });
  return NextResponse.json({ protocol: data.id.slice(0, 8).toUpperCase() }, { status: 201, headers: noStore });
}
