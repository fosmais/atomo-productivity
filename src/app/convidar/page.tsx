import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import UniverseNav from "@/components/universe-nav";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import MikaHelpDesk from "@/components/mika-help-desk";
import InvitePanel from "./invite-panel";

async function InviteContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?next=%2Fconvidar");
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <PlanetHeader planet="voce" title="🎁 Convide um amigo" subtitle={<>Quando seu amigo criar a conta pelo seu link e concluir a primeira missão, você ganha <strong>1 mês do plano Pro</strong>. Até 12 meses por ano.</>} />
        <div className="max-w-3xl space-y-5">
        <InvitePanel />
        <p className="text-xs text-slate-400">Vale para contas novas (até 7 dias após o cadastro). Se você já paga um plano, o mês fica guardado para quando precisar. A MYRYRA não mostra quem você convidou: só os totais.</p>
        </div>
      </div>
      <MikaHelpDesk page="Convide um amigo" />
    </main>
  );
}

export default function ConvidarPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><InviteContent /></Suspense>;
}
