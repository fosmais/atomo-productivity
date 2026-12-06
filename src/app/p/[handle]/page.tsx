import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Public portfolio: opt-in, lists only ACTIVE certificates. Rendered per request so
// switching the page off or revoking a certificate takes effect immediately.
export const metadata: Metadata = {
  title: "Portfólio de conquistas | MYRYRA",
  description: "Conquistas com progresso verificado pela MYRYRA.",
  robots: { index: false, follow: false },
  openGraph: { title: "Portfólio de conquistas verificado pela MYRYRA", description: "Progresso que se prova.", locale: "pt_BR", type: "profile" },
};

type Row = {
  display_name: string; headline: string | null; certificate_token: string | null; journey_title: string | null;
  verified_missions: number | null; completed_missions: number | null; total_missions: number | null;
  last_verified_at: string | null; issued_at: string | null;
};

async function loadPortfolio(handle: string): Promise<Row[] | null> {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/i.test(handle)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await supabase.rpc("myryra_get_public_portfolio", { p_handle: handle });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return data as Row[];
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

async function PortfolioView({ params }: { params: Promise<{ handle: string }> }) {
  await connection();
  const { handle } = await params;
  const rows = await loadPortfolio(handle);
  if (!rows) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
        <h1 className="text-2xl font-bold">Portfólio não encontrado</h1>
        <p className="mt-3 text-sm text-violet-100/80">O endereço pode estar incorreto ou a pessoa deixou o portfólio privado.</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold hover:bg-violet-500">Conhecer a MYRYRA</Link>
      </div>
    );
  }
  const profile = rows[0];
  const certs = rows.filter(r => r.certificate_token);
  const totalVerified = certs.reduce((s, c) => s + (c.verified_missions ?? 0), 0);
  return (
    <div className="mx-auto max-w-2xl">
      <section className="rounded-3xl border border-violet-400/30 bg-gradient-to-br from-[#26104d] to-[#0b1124] p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-violet-300">Portfólio de conquistas</p>
        <h1 className="mt-2 text-3xl font-bold">{profile.display_name}</h1>
        {profile.headline && <p className="mt-2 text-violet-100">{profile.headline}</p>}
        <div className="mt-6 flex gap-6">
          <div><p className="text-3xl font-extrabold text-orange-200">{certs.length}</p><p className="text-xs text-violet-200">{certs.length === 1 ? "conquista verificada" : "conquistas verificadas"}</p></div>
          <div><p className="text-3xl font-extrabold text-orange-200">{totalVerified}</p><p className="text-xs text-violet-200">missões aprovadas</p></div>
        </div>
      </section>
      <ul className="mt-5 space-y-3">
        {certs.length === 0 && <li className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-violet-100">Ainda sem conquistas públicas. Volte em breve.</li>}
        {certs.map(c => (
          <li key={c.certificate_token!}>
            <Link href={`/c/${c.certificate_token}`} className="block rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-violet-400/50">
              <p className="text-xs font-semibold text-emerald-300">✓ Verificado pela MYRYRA</p>
              <p className="mt-1 text-lg font-semibold">{c.journey_title ?? "Jornada pessoal"}</p>
              <p className="mt-1 text-sm text-violet-100">{c.verified_missions} {c.verified_missions === 1 ? "missão aprovada" : "missões aprovadas"} · {c.completed_missions}/{c.total_missions} concluídas{c.issued_at ? ` · ${dateFormat.format(new Date(c.issued_at))}` : ""}</p>
              <p className="mt-2 text-xs text-violet-300">Ver certificado →</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-xs text-violet-300/80">Cada conquista só é contada quando a missão passa na avaliação. Progresso que se prova.</p>
    </div>
  );
}

export default function PortfolioPage({ params }: { params: Promise<{ handle: string }> }) {
  return (
    <main className="min-h-screen bg-[#0C0816] px-4 py-10 text-white">
      <header className="mx-auto mb-8 flex max-w-2xl items-center justify-between">
        <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
        <Link href="/login?mode=signup" className="text-xs font-semibold text-violet-300 hover:text-white">Criar meu portfólio</Link>
      </header>
      <Suspense fallback={<p className="text-center text-sm text-violet-200">Carregando portfólio...</p>}>
        <PortfolioView params={params} />
      </Suspense>
    </main>
  );
}
