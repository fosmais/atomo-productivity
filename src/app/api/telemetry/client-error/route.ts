import { NextResponse } from "next/server";
import { pathOnly, scrub } from "@/lib/telemetry/scrub";

const KINDS = new Set(["js", "promise", "api", "render", "feedback"]);

/**
 * Errors seen by people in the browser, logged (scrubbed, no personal data) so they show up in the
 * Vercel runtime logs under "[client-error]" before anyone has to report them.
 */
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > 4000) return new Response(null, { status: 400 });
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  const kind = typeof body.kind === "string" && KINDS.has(body.kind) ? body.kind : null;
  if (!kind) return new Response(null, { status: 400 });
  const status = Number.isInteger(body.status) ? Number(body.status) : undefined;
  console.error("[client-error]", JSON.stringify({ kind, page: pathOnly(body.page), api: body.api ? pathOnly(body.api) : undefined, status, message: scrub(body.message) }));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
