import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import ResolveHub from "./resolve-hub";

async function ResolveContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="resolve" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <PlanetHeader planet="resolve" title="A MIKA resolve para você" subtitle="Transporte, hospedagem, onde comer e o que mais precisar, do seu jeito." />
        <ResolveHub />
      </div>
      <MikaHelpDesk page="Resolve" />
    </main>
  );
}

export default function ResolvePage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><ResolveContent /></Suspense>;
}
