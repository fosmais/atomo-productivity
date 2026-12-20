import { redirect } from "next/navigation";
import { LanguageSwitch, T } from "@/components/i18n";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import ReferralClaimer from "@/components/referral-claimer";
import { PAGE_WIDTH } from "@/components/planet-header";
import HomeShelves from "./home-shelves";
import CaptureBar from "@/components/capture-bar";
import ThemePicker from "@/components/theme-picker";

async function HomeContent({ quickCapture }: { quickCapture: boolean }) {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login");
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id))) redirect("/privacy/accept");
  const { count } = await supabase.from("myryra_journeys").select("id", { count: "exact", head: true }).eq("owner_id", user.id).neq("status", "archived");
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : "";
  const firstDream = typeof user.user_metadata?.first_dream === "string" ? user.user_metadata.first_dream : null;
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <ReferralClaimer />
      <div className={PAGE_WIDTH}>
        <div className="flex justify-end lg:hidden"><LanguageSwitch /></div>
        {quickCapture && <div className="mt-2 lg:mt-4"><CaptureBar /></div>}
        <div className="mt-2 lg:mt-4">
          <HomeShelves firstName={firstName} firstDream={firstDream} hasJourneys={(count ?? 0) > 0} more={<>
            {!quickCapture && <section aria-label="Anotar"><CaptureBar /></section>}
            <section aria-label="Cores do app" className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-sm font-semibold text-slate-200">🎨 <T>{"Cores do app"}</T></p>
              <div className="mt-3"><ThemePicker compact /></div>
            </section>
          </>} />
        </div>
      </div>
      <MikaHelpDesk page="Você (início)" />
    </main>
  );
}

async function HojeWithParams({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <HomeContent quickCapture={params.anotar === "1"} />;
}

export default function HojePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><HojeWithParams searchParams={searchParams} /></Suspense>;
}
