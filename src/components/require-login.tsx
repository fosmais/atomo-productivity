import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";

async function Guard({ next, children }: { next: string; children: ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login");
  return <>{children}</>;
}

/** Server-side login gate for app pages built as client components (found by the E2E suite). */
export default function RequireLogin({ next, children }: { next: string; children: ReactNode }) {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><Guard next={next}>{children}</Guard></Suspense>;
}
