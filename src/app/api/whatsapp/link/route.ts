import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { publicNumber, whatsappConfigured } from "@/lib/whatsapp/cloud";

/** Is my WhatsApp connected? (own row via RLS) */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data } = await auth.supabase.from("myryra_whatsapp_links").select("wa_id,linked_at").eq("owner_id", auth.user.id).maybeSingle();
  return NextResponse.json({ available: whatsappConfigured() && Boolean(publicNumber()), linked: Boolean(data), phone: data ? `•••• ${String(data.wa_id).slice(-4)}` : null }, { headers: noStore });
}

/** New one-time code (15 min). The person sends it from their own WhatsApp, which proves the number is theirs. */
export async function POST() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const number = publicNumber();
  if (!whatsappConfigured() || !number) return NextResponse.json({ error: "MIKA no WhatsApp ainda não está disponível." }, { status: 503, headers: noStore });
  const admin = createSupabaseAdmin();
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const { error } = await admin.from("myryra_whatsapp_link_codes").upsert({ owner_id: auth.user.id, code, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() }, { onConflict: "owner_id" });
    if (!error) return NextResponse.json({ code, url: `https://wa.me/${number}?text=${encodeURIComponent(`MIKA ${code}`)}` }, { headers: noStore });
  }
  return NextResponse.json({ error: "Não foi possível gerar o código agora." }, { status: 503, headers: noStore });
}

/** Disconnect. */
export async function DELETE() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  await auth.supabase.from("myryra_whatsapp_links").delete().eq("owner_id", auth.user.id);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
