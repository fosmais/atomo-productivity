import Link from "next/link";
import BackButton from "@/components/back-button";
import MikaHelpDesk from "@/components/mika-help-desk";
import { COMPANY, type LegalDocument } from "./types";

export function LegalPage({ doc, other }: { doc: LegalDocument; other: { href: string; label: string } }) {
  return (
    <main id="top" className="min-h-screen bg-[#08061a] text-slate-200">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-[#0d0a22]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-4"><BackButton /><Link href="/" className="hidden text-sm font-extrabold tracking-[.3em] text-white sm:inline">MYRYRA</Link></div>
          <nav className="flex gap-4 text-sm"><Link href={other.href} className="text-violet-300 hover:text-white">{other.label}</Link><Link href="/login" className="text-violet-300 hover:text-white">Entrar</Link></nav>
        </div>
      </header>
      <div className="mx-auto grid max-w-5xl gap-10 px-5 py-10 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav aria-label="Índice" className="sticky top-20 space-y-1 text-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Nesta página</p>
            {doc.sections.map(s => <a key={s.id} href={`#${s.id}`} className="block rounded-lg px-2 py-1 text-slate-400 hover:bg-white/5 hover:text-white">{s.title}</a>)}
          </nav>
        </aside>
        <article className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-violet-300">{doc.effectiveLabel}</p>
          <h1 className="mt-2 text-3xl font-bold text-white sm:text-4xl">{doc.title}</h1>
          <section aria-label="Resumo" className="mt-6 rounded-2xl border border-violet-400/30 bg-violet-500/10 p-5">
            <h2 className="text-sm font-semibold text-white">Resumo em linguagem simples</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6">
              {doc.summary.map(line => <li key={line} className="flex gap-2"><span aria-hidden="true" className="text-violet-300">•</span><span>{line}</span></li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-400">O resumo ajuda na leitura, mas o texto completo abaixo é o que vale.</p>
          </section>
          <details className="mt-6 rounded-xl border border-white/10 p-4 lg:hidden">
            <summary className="cursor-pointer text-sm font-semibold text-white">Índice</summary>
            <nav className="mt-2 space-y-1 text-sm">{doc.sections.map(s => <a key={s.id} href={`#${s.id}`} className="block py-1 text-violet-300">{s.title}</a>)}</nav>
          </details>
          <div className="mt-8 space-y-10">
            {doc.sections.map(s => (
              <section key={s.id} id={s.id} className="scroll-mt-20">
                <h2 className="text-xl font-semibold text-white">{s.title}</h2>
                {s.paragraphs.map(p => <p key={p} className="mt-3 leading-7">{p}</p>)}
                {s.bullets && <ul className="mt-3 space-y-2 leading-7">{s.bullets.map(b => <li key={b} className="flex gap-3"><span aria-hidden="true" className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" /><span>{b}</span></li>)}</ul>}
              </section>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-3"><BackButton /><a href="#top" className="text-sm text-violet-300 hover:text-white">↑ Voltar ao topo</a></div>
          <footer className="mt-8 border-t border-white/10 pt-6 text-sm text-slate-400">
            <p>{COMPANY.legalName} · CNPJ {COMPANY.cnpj}</p>
            <p className="mt-1">Dúvidas ou pedidos sobre seus dados: <a href={`mailto:${COMPANY.email}`} className="text-violet-300 underline">{COMPANY.email}</a></p>
          </footer>
        </article>
      </div>
      <MikaHelpDesk page={doc.title} />
    </main>
  );
}
