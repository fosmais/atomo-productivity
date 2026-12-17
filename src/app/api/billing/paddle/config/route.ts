import { NextResponse, connection } from "next/server";
import { PADDLE_USD_CENTS, paddleReady } from "@/lib/billing/paddle";

/** Public: whether international (USD) checkout is open, plus display prices. No secrets. Read at request time. */
export async function GET() {
  await connection();
  return NextResponse.json({ enabled: paddleReady(), usdCents: PADDLE_USD_CENTS }, { headers: { "Cache-Control": "public, max-age=60" } });
}
