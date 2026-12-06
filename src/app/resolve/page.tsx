import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import UniverseNav from "@/components/universe-nav";
import MikaHelpDesk from "@/components/mika-help-desk";
import ResolveHub from "./resolve-hub";

async function ResolveContent() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="resolve" />
      <div className="mx-auto max-w-xl space-y-4">
        <header className="rounded-2xl border border-violet-400/30 bg-violet-950/40 p-5">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">⚡ Resolve</p>
          <h1 className="mt-2 text-2xl font-semibold">A MIKA resolve para você</h1>
          <p className="mt-2 text-sm text-slate-300">Transporte, hospedagem, onde comer e o que mais precisar, do seu jeito.</p>
        </header>
        <ResolveHub />
      </div>
      <MikaHelpDesk page="Resolve" />
    </main>
  );
}

export default function ResolvePage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#070b1a]" />}><ResolveContent /></Suspense>;
}
