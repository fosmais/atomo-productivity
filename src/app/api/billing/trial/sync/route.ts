import { NextResponse } from "next/server";
import { linkTrialSubscription, trialEnabled } from "@/lib/billing/trial";
import { noStore, requireUser } from "@/lib/supabase/route-auth";

/** When the person comes back from the Asaas page: link the trial subscription (re-read from Asaas). */
export async function POST() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  if (!trialEnabled()) return NextResponse.json({ started: false }, { headers: noStore });
  try {
    return NextResponse.json({ started: await linkTrialSubscription(auth.user.id) }, { headers: noStore });
  } catch {
    return NextResponse.json({ started: false }, { headers: noStore });
  }
}
