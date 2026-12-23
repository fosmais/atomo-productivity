import { createSupabaseAdmin } from "@/lib/supabase/admin";

const STEPS = new Set(["open", "draft", "guest_open"]);

/** Adds 1 to today's count of a Tá combinado step. Receives and stores no personal data, address or device. */
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const step = (await request.text().catch(() => "")).slice(0, 20);
  if (!STEPS.has(step)) return new Response(null, { status: 400 });
  try { const { error } = await createSupabaseAdmin().rpc("myryra_deal_count", { p_step: step }); if (error) console.error("[deals] count_failed", error.code); } catch { /* counting never breaks the page */ }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
