import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import TogetherApp from "./together-app";

export const metadata: Metadata = { title: "Primeiro passo juntos | MYRYRA", robots: { index: false, follow: false } };

async function JuntosContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?next=%2Fjuntos");
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login?next=%2Fjuntos");
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id))) redirect("/privacy/accept");
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : "";
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="planeja" />
      <div className={`${PAGE_WIDTH} space-y-4 lg:mt-4`}>
        <PlanetHeader planet="planeja" title="💜 Primeiro passo juntos" subtitle="Aquilo que você vive adiando vira um passo desta semana, com alguém do seu lado." mascot />
        <TogetherApp firstName={firstName} />
      </div>
      <MikaHelpDesk page="Primeiro passo juntos" />
    </main>
  );
}

export default function JuntosPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><JuntosContent /></Suspense>;
}
