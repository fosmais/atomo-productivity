import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import HouseApp from "./house-app";
import OpenCasa from "./open-casa";

export const metadata: Metadata = {
  title: "Casa: tarefas e compras divididas | MYRYRA",
  description: "Cada tarefa com um responsável, a lista de compras de todos e o histórico de quem já fez. Grátis para até 8 pessoas.",
  alternates: { canonical: "https://www.myryra.com/casa" },
  openGraph: { title: "A casa é de todos. A lista também.", description: "Dividam as tarefas e as compras da casa. Grátis para até 8 pessoas.", locale: "pt_BR", type: "website", url: "https://www.myryra.com/casa" },
};

async function CasaContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return <OpenCasa />;
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login?next=%2Fcasa");
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id))) redirect("/privacy/accept");
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : "";
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="organiza" />
      <div className={`${PAGE_WIDTH} space-y-4 lg:mt-4`}>
        <PlanetHeader planet="organiza" title="🤝 Casa compartilhada" subtitle="Dividam as tarefas da casa e da família: cada uma com responsável, data e quem já fez." />
        <HouseApp firstName={firstName} />
      </div>
      <MikaHelpDesk page="Casa compartilhada" />
    </main>
  );
}

export default function CasaPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><CasaContent /></Suspense>;
}
