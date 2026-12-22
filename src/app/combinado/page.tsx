import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import DealsApp from "./deals-app";

export const metadata: Metadata = { title: "Tá combinado | MYRYRA", robots: { index: false, follow: false } };

async function CombinadoContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?next=%2Fcombinado");
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login?next=%2Fcombinado");
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id))) redirect("/privacy/accept");
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : "";
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="planeja" />
      <div className={`${PAGE_WIDTH} space-y-4 lg:mt-4`}>
        <PlanetHeader planet="planeja" title="🤝 Tá combinado" subtitle="O “vamos marcar” do grupo vira data fechada, por um link no WhatsApp." mascot />
        <DealsApp firstName={firstName} />
      </div>
      <MikaHelpDesk page="Tá combinado" />
    </main>
  );
}

export default function CombinadoPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><CombinadoContent /></Suspense>;
}
