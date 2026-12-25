import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import PlayStoreLink from "@/components/play-store-link";

export const metadata: Metadata = {
  title: "MYRYRA | Seu sonho, com data marcada.",
  description:
    "O “vamos marcar” do grupo vira data fechada por um link, sem ninguém criar conta. E o seu sonho vira um plano com a MIKA.",
  openGraph: {
    title: "MYRYRA | Seu sonho, com data marcada.",
    description: "Seu sonho, com data marcada. Com a MIKA, sua assistente de IA.",
    locale: "pt_BR",
    type: "website",
  },
};

const example = [{ day: "Sáb, 9 jan", can: 4, best: false }, { day: "Dom, 10 jan", can: 5, best: false }, { day: "Sáb, 16 jan", can: 8, best: true }];

// Only features that exist today are listed here (product rule: never advertise unimplemented features).
const steps = [
  { n: "1", title: "Conte sua meta", text: "\"Passar no concurso público\", \"abrir minha ONG\", \"tirar meu negócio do papel\". A MIKA transforma isso em um plano com etapas claras." },
  { n: "2", title: "O plano vira agenda", text: "Cada passo ganha dia e hora no seu Google Agenda. Você aprova antes: nada entra sem o seu ok." },
  { n: "3", title: "A MIKA te ensina o que falta", text: "Aulas curtas, no seu nível e no tempo que você tem. Travou? Ela explica de outro jeito." },
  { n: "4", title: "Você prova que evoluiu", text: "A missão só conta depois de uma avaliação rápida. Passou? Ganha pontos MYRA e um certificado que qualquer pessoa pode verificar." },
];

const pillars = [
  { title: "Evolução de verdade, não sequência de dias", text: "Outros apps contam quantos dias seguidos você abriu o app. A MYRYRA conta o que você comprovou que aprendeu." },
  { title: "Uma prova que você pode mostrar", text: "Certificados verificáveis e um portfólio público com suas conquistas, para colocar no currículo e no LinkedIn." },
  { title: "A IA trabalha, você decide", text: "A MIKA planeja, agenda e ensina, mas só age depois do seu sim. Você continua no controle da sua vida." },
];

// Static public page. Signed-in visitors are redirected to /dashboard in
// src/lib/supabase/proxy.ts (Next 16 forbids cookie access during prerender).
export default function Home() {
  return (
    <main className="min-h-screen bg-[#0C0816] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-xl font-extrabold tracking-[0.3em]">MYRYRA</span>
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/sonhos" className="hidden text-violet-200 hover:text-white sm:inline">Sonhos</Link>
          <Link href="/planos" className="text-violet-200 hover:text-white">Planos</Link>
          <Link href="/login" className="rounded-full border border-violet-400/60 px-4 py-2 font-semibold hover:bg-violet-500/20">Entrar</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-8 md:grid-cols-2">
        <div className="space-y-6">
          <h1 className="text-4xl font-extrabold leading-tight md:text-6xl">
            O “vamos marcar” <span className="text-emerald-300">que acontece.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-violet-100/90">
            Mande um link no grupo. Cada um diz quando pode, sem baixar nada e sem criar conta. A MYRYRA acha a melhor data.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/combinado" className="flex min-h-12 items-center rounded-xl bg-emerald-400 px-6 py-3 font-semibold text-emerald-950 hover:bg-emerald-300">Combinar com meu grupo</Link>
            <a href="#sonho" className="flex min-h-12 items-center rounded-xl border border-violet-400/40 px-6 py-3 font-semibold text-violet-100 hover:bg-violet-500/10">Planejar um sonho</a>
          </div>
          <p className="text-sm text-violet-200/80">Grátis para todo o grupo.</p>
          <PlayStoreLink />
        </div>
        <div className="mx-auto w-full max-w-sm rounded-3xl bg-white p-6 text-[#2A1258]" role="img" aria-label="Exemplo: Churrasco da turma, sábado 16 de janeiro às 13h, 8 de 9 pessoas podem ir">
          <p className="text-sm text-[#6B5A8C]">🍖 Exemplo: churrasco da turma</p>
          <ul className="mt-4 space-y-2">
            {example.map(x => (
              <li key={x.day} className={`rounded-2xl p-3 ${x.best ? "bg-emerald-100 ring-2 ring-emerald-500" : "bg-[#F4F0FA]"}`}>
                <span className="flex items-baseline justify-between gap-3"><b className="text-lg">{x.day}</b><span className={`text-sm font-semibold ${x.best ? "text-emerald-800" : "text-[#6B5A8C]"}`}>{x.can} de 9 podem</span></span>
                <span className="mt-2 block h-2 rounded-full bg-black/10"><span className={`block h-2 rounded-full ${x.best ? "bg-emerald-500" : "bg-[#B7A3D9]"}`} style={{ width: `${(x.can / 9) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xl font-extrabold text-emerald-700">✅ Tá combinado!</p>
        </div>
      </section>

      <section id="sonho" className="border-t border-violet-900/60 py-16"><div className="mx-auto grid max-w-6xl items-center gap-10 px-6 md:grid-cols-2">
        <div className="space-y-6">
          <h2 className="text-3xl font-extrabold leading-tight md:text-5xl">
            Seu sonho,<br />
            <span className="bg-gradient-to-r from-violet-300 to-orange-300 bg-clip-text text-transparent">com data marcada.</span>
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-violet-100/90">
            Diga o que você quer conquistar. A MIKA transforma sua meta em plano, coloca na sua agenda,
            ensina o que falta e só comemora quando você realmente evoluiu.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login?mode=signup" className="rounded-xl bg-violet-600 px-6 py-3 font-semibold shadow-lg shadow-violet-900/50 hover:bg-violet-500">
              Começar grátis
            </Link>
            <a href="#como-funciona" className="rounded-xl border border-violet-400/40 px-6 py-3 font-semibold text-violet-100 hover:bg-violet-500/10">
              Como funciona
            </a>
          </div>
        </div>
        <div className="flex justify-center">
          <Image
            src="/myka-transparente.png"
            alt="MIKA, a gata assistente da MYRYRA, com coleira 1618 e aura laranja"
            width={420}
            height={420}
            className="h-auto w-72 drop-shadow-[0_0_40px_rgba(249,115,22,0.35)] md:w-96"
          />
        </div>
      </div></section>

      <section id="como-funciona" className="border-t border-violet-900/60 bg-[#110B22] py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-2xl font-bold md:text-3xl">Como a MIKA realiza seu sonho</h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-4">
            {steps.map(step => (
              <li key={step.n} className="rounded-2xl border border-violet-800/60 bg-[#1A1230] p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 font-bold">{step.n}</span>
                <h3 className="mt-4 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-violet-100/80">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-2xl font-bold md:text-3xl">Por que a MYRYRA é diferente</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {pillars.map(pillar => (
              <article key={pillar.title} className="rounded-2xl border border-orange-400/30 bg-gradient-to-b from-[#1F1533] to-[#140D24] p-6">
                <h3 className="text-lg font-semibold text-orange-200">{pillar.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-violet-100/85">{pillar.text}</p>
              </article>
            ))}
          </div>
          <aside className="mt-8 rounded-2xl border border-violet-500/40 bg-violet-600/10 p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-300">Para qualquer sonho</p>
            <p className="mt-2 text-lg font-semibold">Seja qual for a sua meta, a MIKA monta o caminho com você.</p>
            <ul className="mt-4 flex flex-wrap gap-2 text-sm text-violet-100">
              {["Passar no concurso", "Abrir uma ONG", "Lançar meu negócio", "Aprender a programar", "Correr uma maratona", "Escrever um livro", "Mudar de carreira", "Terminar a faculdade"].map(goal => (
                <li key={goal} className="rounded-full border border-violet-400/30 bg-white/[0.04] px-3 py-1">{goal}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-violet-100/80">Vai prestar concurso? Envie o PDF do edital e a MIKA monta o plano de estudos até a data da prova.</p>
            <Link href="/login?mode=signup" className="mt-5 inline-block rounded-xl bg-orange-500 px-5 py-3 font-semibold text-[#1a0d00] hover:bg-orange-400">Começar meu plano grátis</Link>
          </aside>
        </div>
      </section>

      <section className="border-t border-violet-900/60 bg-[#110B22] py-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">Qual meta você quer conquistar?</h2>
          <p className="text-violet-100/85">Crie sua conta grátis e conte para a MIKA. Ela monta o primeiro passo com você.</p>
          <Link href="/login" className="rounded-xl bg-violet-600 px-8 py-3 font-semibold hover:bg-violet-500">Começar grátis</Link>
          <p className="text-xs text-violet-300/70">🔒 Seus dados protegidos conforme a LGPD, com verificação em duas etapas.</p>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-violet-300/70">
        <span>© MYRYRA · Fiat Lux</span>
        <nav className="flex gap-4">
          <a href="/privacidade" className="hover:text-white">Privacidade</a>
          <a href="/termos" className="hover:text-white">Termos de Uso</a>
          <a href="/reembolso" className="hover:text-white">Reembolso</a>
          <a href="mailto:support@myryra.com" className="hover:text-white">support@myryra.com</a>
        </nav>
      </footer>
    </main>
  );
}
