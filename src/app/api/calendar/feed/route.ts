import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

/** Status of the personal calendar link (never returns the secret). */
export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.supabase.from("myryra_calendar_feeds").select("created_at,last_accessed_at").eq("owner_id", auth.user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Link de agenda indisponível." }, { status: 503, headers: noStore });
  return NextResponse.json({ active: Boolean(data), createdAt: data?.created_at ?? null, lastAccessedAt: data?.last_accessed_at ?? null }, { headers: noStore });
}

/** Create (or replace) the link. The secret is shown once; only its hash is stored. */
export async function POST(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  const { error } = await auth.supabase.rpc("myryra_set_calendar_feed", { p_token_hash: hash });
  if (error) return NextResponse.json({ error: "Não foi possível criar o link de agenda." }, { status: 503, headers: noStore });
  const origin = new URL(request.url).origin;
  const url = `${origin}/api/calendar/feed/${token}.ics`;
  return NextResponse.json({ url, webcal: url.replace(/^https?:/, "webcal:") }, { status: 201, headers: noStore });
}

/** Turn the link off: calendars stop receiving updates. */
export async function DELETE() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const { error } = await auth.supabase.rpc("myryra_revoke_calendar_feed");
  if (error) return NextResponse.json({ error: "Não foi possível desativar o link." }, { status: 503, headers: noStore });
  return NextResponse.json({ active: false }, { headers: noStore });
}
