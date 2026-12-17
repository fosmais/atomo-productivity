import { NextResponse } from "next/server";
import { PADDLE_USD_CENTS, paddleReady } from "@/lib/billing/paddle";

/** Public: whether international (USD) checkout is open, plus display prices. No secrets. */
export async function GET() {
  return NextResponse.json({ enabled: paddleReady(), usdCents: PADDLE_USD_CENTS }, { headers: { "Cache-Control": "public, max-age=300" } });
}
