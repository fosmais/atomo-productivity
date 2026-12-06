import { NextResponse } from "next/server";

/** Current deployment id, so open tabs can detect a newer MYRYRA version. */
export function GET() {
  return NextResponse.json({ id: process.env.VERCEL_DEPLOYMENT_ID ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
