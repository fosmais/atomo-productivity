import { NextResponse } from "next/server";
import { noStore, requireUser, uuidPattern } from "@/lib/supabase/route-auth";

// Dupla de meta (E4) — end a pairing: the owner revokes or the partner leaves.
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Identificador inválido." }, { status: 400, headers: noStore });
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.rpc("myryra_end_buddy", { p_id: id });
  if (error) return NextResponse.json({ error: "Não foi possível encerrar." }, { status: 503, headers: noStore });
  if (data !== true) return NextResponse.json({ error: "Dupla não encontrada." }, { status: 404, headers: noStore });
  return NextResponse.json({ ended: true }, { headers: noStore });
}
