import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { hasCurrentLegalAcceptance } from "@/lib/privacy/legal-acceptance";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import TodayBriefing from "../journey/today-briefing";
import { PLANETS } from "@/lib/universe/planets";
import ReferralClaimer from "@/components/referral-claimer";
import ConciergeDay from "./concierge-day";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import WeeklyReview from "./weekly-review";

/** Weekly ritual from Saturday to Monday (São Paulo, UTC-03:00). Request-time only. */
function isWeeklyRitualDay(): boolean {
  const weekday = new Date(new Date().getTime() - 3 * 3_600_000).getUTCDay();
  return weekday === 6 || weekday === 0 || weekday === 1;
}

async function HomeContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login");
  if (process.env.MYRYRA_LEGAL_ACCEPTANCE_GATE_ENABLED === "true" && !(await hasCurrentLegalAcceptance(user.id))) redirect("/privacy/accept");
  const { count } = await supabase.from("myryra_journeys").select("id", { count: "exact", head: true }).eq("owner_id", user.id).neq("status", "archived");
  const firstName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : "";
  const planets = PLANETS.filter(p => p.id !== "voce");
  const showWeekly = (count ?? 0) > 0 && isWeeklyRitualDay();
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <ReferralClaimer />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <PlanetHeader planet="voce" mascot title={firstName ? `Olá, ${firstName}!` : "Olá!"} subtitle="A MIKA organiza, ensina, planeja e resolve. Você no centro." />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start">
          <div className="min-w-0 space-y-5 lg:col-start-1">
            {(count ?? 0) > 0 ? <TodayBriefing firstName={firstName} /> : (
              <section className="rounded-2xl border border-orange-300/40 bg-orange-400/10 p-5">
                <h2 className="text-lg font-bold">Qual é o seu sonho?</h2>
                <p className="mt-1 text-sm text-orange-50/90">Comece por aqui: a MIKA transforma seu sonho em um plano, e a primeira missão cabe no seu dia de hoje.</p>
                <Link href="/journey#journey-create" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-orange-500 px-5 text-sm font-semibold text-[#1a0d00] hover:bg-orange-400">Começar meu primeiro sonho</Link>
              </section>
            )}
          </div>
          <aside className="min-w-0 space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <ConciergeDay />
          </aside>
          <div className="min-w-0 space-y-5 lg:col-start-1">
            {showWeekly && <WeeklyReview />}
            <section aria-labelledby="planets-title">
              <h2 id="planets-title" className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-violet-300">Seus planetas</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {planets.map(p => (
                  <Link key={p.id} href={p.href} className="flex min-h-20 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-violet-400/50 hover:bg-violet-500/10">
                    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-xl">{p.icon}</span>
                    <span className="min-w-0 flex-1"><strong className="block">{p.label}</strong><span className="block text-xs text-slate-400">{p.tagline}</span></span>
                    <span aria-hidden="true" className="text-violet-300">→</span>
                  </Link>
                ))}
              </div>
            </section>
            <section aria-labelledby="me-title" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 id="me-title" className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">Você</h2>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {[["🎁 Convide um amigo", "/convidar"], ["🏆 Retrospectiva", "/retrospectiva"], ["🌐 Meu portfólio", "/journey#journey-tools"], ["💜 Meus gostos", "/meus-gostos"], ["💎 Planos", "/planos"], ["⚙️ Minha conta", "/dashboard#vyra-settings"], ["🔒 Privacidade", "/privacidade"]].map(([label, href]) => (
                  <Link key={href} href={href} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 text-slate-200 hover:border-violet-400/50 hover:text-white">{label}</Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
      <MikaHelpDesk page="Você (início)" />
    </main>
  );
}

export default function HojePage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><HomeContent /></Suspense>;
}
