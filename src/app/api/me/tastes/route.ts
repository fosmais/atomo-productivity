import { NextResponse } from "next/server";
import { noStore, readSmallJson, requireUser } from "@/lib/supabase/route-auth";
import { validateTastes } from "@/lib/tastes/schema";

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_user_tastes").select("tastes,updated_at").eq("owner_id", auth.user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Seus gostos estão indisponíveis agora." }, { status: 503, headers: noStore });
  let tastes = {};
  try { tastes = data?.tastes ? validateTastes(data.tastes) : {}; } catch { tastes = {}; }
  return NextResponse.json({ tastes, updatedAt: data?.updated_at ?? null }, { headers: noStore });
}

export async function PUT(request: Request) {
  const body = await readSmallJson(request, 8192);
  if (body instanceof NextResponse) return body;
  let tastes;
  try { tastes = validateTastes(body.tastes); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers: noStore }); }
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_save_user_tastes", { p_tastes: tastes });
  if (error) return NextResponse.json({ error: "Não foi possível salvar seus gostos." }, { status: 503, headers: noStore });
  return NextResponse.json({ tastes }, { headers: noStore });
}

export async function DELETE() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_delete_user_tastes");
  if (error) return NextResponse.json({ error: "Não foi possível apagar seus gostos." }, { status: 503, headers: noStore });
  return NextResponse.json({ tastes: {} }, { headers: noStore });
}
