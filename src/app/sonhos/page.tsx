import type { Metadata } from "next";
import Link from "next/link";
import { DREAMS, DREAM_SOURCE, DREAM_SOURCE_URL } from "@/lib/dreams/catalog";

export const metadata: Metadata = {
  title: "Sonhos do Brasil: transforme o seu em plano | MYRYRA",
  description: "Casa própria, negócio, viagem, carro, faculdade ou concurso: escolha o seu sonho e a MIKA monta o plano em missões de 10 minutos por dia.",
  alternates: { canonical: "https://www.myryra.com/sonhos" },
  openGraph: { title: "Sonhos do Brasil | MYRYRA", description: "Escolha o seu sonho e a MIKA transforma em plano, agenda e aulas.", locale: "pt_BR", type: "website", url: "https://www.myryra.com/sonhos" },
};

export default function DreamsIndex() {
  return (
    <main className="min-h-screen bg-[#0C0816] px-5 py-8 text-white">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
          <Link href="/login" className="rounded-full border border-violet-400/60 px-4 py-2 text-sm font-semibold hover:bg-violet-500/20">Entrar</Link>
        </header>
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-orange-200">Sonhos do Brasil</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Qual é o seu sonho?</h1>
        <p className="mt-3 text-violet-100/90">Os sonhos mais citados pelos brasileiros, prontos para virar plano. A MIKA divide em missões de 10 minutos, coloca na sua agenda e ensina o que faltar.</p>
        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DREAMS.map(d => (
            <li key={d.slug}>
              <Link href={`/sonhos/${d.slug}`} className="flex h-full items-start gap-3 rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4 transition hover:border-violet-300/60 hover:bg-[#1a1540]">
                <span aria-hidden="true" className="text-3xl">{d.emoji}</span>
                <span className="min-w-0">
                  <strong className="block">{d.label}</strong>
                  {d.stat && <span className="mt-0.5 block text-xs text-orange-200">{d.stat}</span>}
                  <span className="mt-1 block text-sm text-slate-300">{d.headline}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-xs text-slate-500">Ranking: <a href={DREAM_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline">{DREAM_SOURCE}</a>.</p>
      </div>
    </main>
  );
}
