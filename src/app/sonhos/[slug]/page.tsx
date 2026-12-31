import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DREAMS, DREAM_SOURCE, DREAM_SOURCE_URL, dreamBySlug } from "@/lib/dreams/catalog";

// Static, public "Sonhos do Brasil" page: one per dream, for search and campaigns.
// Only features that exist today are described (product rule).
export function generateStaticParams() {
  return DREAMS.map(d => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const dream = dreamBySlug(slug);
  if (!dream) return { title: "Sonhos do Brasil | MYRYRA" };
  const title = `${dream.label}: ${dream.headline} | MYRYRA`;
  return {
    title,
    description: dream.pitch,
    alternates: { canonical: `https://www.myryra.com/sonhos/${dream.slug}` },
    openGraph: { title, description: dream.pitch, locale: "pt_BR", type: "website", url: `https://www.myryra.com/sonhos/${dream.slug}` },
  };
}

export default async function DreamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dream = dreamBySlug(slug);
  if (!dream) notFound();
  const start = `/login?mode=signup&next=${encodeURIComponent(`/journey?dream=${dream.slug}`)}`;
  const others = DREAMS.filter(d => d.slug !== dream.slug);
  return (
    <main className="min-h-screen bg-[#0C0816] px-5 py-8 text-white">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
          <Link href="/sonhos" className="text-sm text-violet-200 hover:text-white">Sonhos do Brasil</Link>
        </header>

        <section className="rounded-3xl border border-violet-400/30 bg-gradient-to-br from-[#26104d] to-[#0b1124] p-6 sm:p-8">
          <p className="text-4xl" aria-hidden="true">{dream.emoji}</p>
          {dream.stat && <p className="mt-3 text-xs font-semibold uppercase tracking-[.2em] text-orange-200">{dream.stat}</p>}
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{dream.label}</h1>
          <p className="mt-1 text-xl text-violet-100">{dream.headline}</p>
          <p className="mt-4 text-violet-100/90">{dream.pitch}</p>
          <Link href={start} className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-orange-500 px-6 font-semibold text-[#1a0d00] hover:bg-orange-400">Começar meu plano grátis</Link>
          <p className="mt-2 text-xs text-violet-200/80">A MIKA monta a jornada e a primeira missão cabe no seu dia de hoje.</p>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-bold">Como a MIKA divide esse sonho</h2>
          <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {dream.missions.map((m, i) => (
              <li key={m} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violet-500/30 text-sm font-bold">{i + 1}</span>
                <span className="text-sm">{m}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-slate-400">Missões de exemplo. A sua jornada é montada para o seu prazo e os seus dias livres.</p>
        </section>

        <section className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            ["🗓️", "Vira agenda", "Cada passo ganha dia e hora, e a MIKA lembra você."],
            ["✎", "Ensina o que falta", "Aulas curtas no seu nível, com revisões no tempo certo."],
            [dream.money ? "🐷" : "🏅", dream.money ? "Cofrinho do sonho" : "Progresso que se prova", dream.money ? "Veja quanto falta e quanto guardar por mês." : "Nas missões com aula, a MIKA avalia se você aprendeu."],
          ].map(([icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p aria-hidden="true" className="text-2xl">{icon}</p>
              <h3 className="mt-1 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-slate-300">{d}</p>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-bold">Outros sonhos dos brasileiros</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map(d => <li key={d.slug}><Link href={`/sonhos/${d.slug}`} className="inline-flex min-h-10 items-center rounded-full border border-violet-300/30 px-3 text-sm text-violet-100 hover:bg-violet-500/15">{d.emoji} {d.label}</Link></li>)}
          </ul>
        </section>

        <footer className="mt-10 border-t border-white/10 pt-4 text-xs text-slate-500">
          Ranking: <a href={DREAM_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline">{DREAM_SOURCE}</a>. A MYRYRA organiza e ensina; não faz recomendação de investimento nem movimenta dinheiro.
          {" · "}<Link href="/privacidade" className="underline">Privacidade</Link> · <Link href="/termos" className="underline">Termos</Link>
        </footer>
      </div>
    </main>
  );
}
