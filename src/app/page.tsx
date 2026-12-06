import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "MYRYRA | Metas que viram agenda. Progresso que se prova.",
  description:
    "Diga o que você quer conquistar. A MIKA transforma sua meta em plano, coloca na sua agenda, ensina o que falta e só comemora quando você realmente evoluiu.",
  openGraph: {
    title: "MYRYRA | Your life. In sync.",
    description: "Metas que viram agenda. Progresso que se prova. Com a MIKA, sua assistente de IA.",
    locale: "pt_BR",
    type: "website",
  },
};

async function isSignedIn(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    return !error && Boolean(data.user);
  } catch {
    // Missing configuration or auth outage: show the public page instead of failing.
    return false;
  }
}

// Only features that exist today are listed here (product rule: never advertise unimplemented features).
const steps = [
  { n: "1", title: "Diga sua meta", text: "\"Quero passar na prova de inglês\", \"quero organizar minha rotina de estudos\". A MIKA entende e monta uma jornada com missões." },
  { n: "2", title: "Vira agenda", text: "Missões e aulas ganham horário na sua agenda, conectada ao Google Agenda. Nada é marcado sem a sua aprovação." },
  { n: "3", title: "A MIKA ensina", text: "A MIKA Professora dá aulas no seu nível e no seu ritmo: assunto, nível e duração escolhidos por você." },
  { n: "4", title: "Progresso que se prova", text: "A missão só conta quando você passa na avaliação. Sem atalhos: a recompensa MYRA é evolução de verdade." },
];

const pillars = [
  { title: "Prova de progresso", text: "A maioria dos apps mede quantos dias seguidos você abriu o app. A MYRYRA mede se você evoluiu: recompensa só com avaliação aprovada." },
  { title: "IA que pede licença", text: "A MIKA propõe tarefas, eventos e aulas, mas só executa depois do seu sim. Você continua no controle da sua vida." },
  { title: "Feita no Brasil, com LGPD", text: "Em português, com aceite de privacidade versionado, verificação em duas etapas e seus dados isolados por conta." },
];

export default async function Home() {
  if (await isSignedIn()) redirect("/dashboard");

  return (
    <main className="min-h-screen bg-[#0C0816] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-xl font-extrabold tracking-[0.3em]">MYRYRA</span>
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/planos" className="text-violet-200 hover:text-white">Planos</Link>
          <Link href="/login" className="rounded-full border border-violet-400/60 px-4 py-2 font-semibold hover:bg-violet-500/20">Entrar</Link>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pb-16 pt-8 md:grid-cols-2">
        <div className="space-y-6">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-violet-300">Your life. In sync.</p>
          <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
            Metas que viram agenda.<br />
            <span className="bg-gradient-to-r from-violet-300 to-orange-300 bg-clip-text text-transparent">Progresso que se prova.</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-violet-100/90">
            Diga o que você quer conquistar. A MIKA transforma sua meta em plano, coloca na sua agenda,
            ensina o que falta e só comemora quando você realmente evoluiu.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="rounded-xl bg-violet-600 px-6 py-3 font-semibold shadow-lg shadow-violet-900/50 hover:bg-violet-500">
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
            priority
            className="h-auto w-72 drop-shadow-[0_0_40px_rgba(249,115,22,0.35)] md:w-96"
          />
        </div>
      </section>

      <section id="como-funciona" className="border-t border-violet-900/60 bg-[#110B22] py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-2xl font-bold md:text-3xl">Como funciona</h2>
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
        </div>
      </section>

      <section className="border-t border-violet-900/60 bg-[#110B22] py-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 px-6 text-center">
          <h2 className="text-2xl font-bold md:text-3xl">Qual meta você quer conquistar?</h2>
          <p className="text-violet-100/85">Crie sua conta grátis e conte para a MIKA. Ela monta o primeiro passo com você.</p>
          <Link href="/login" className="rounded-xl bg-violet-600 px-8 py-3 font-semibold hover:bg-violet-500">Começar grátis</Link>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-violet-300/70">
        <span>© {new Date().getFullYear()} MYRYRA · Fiat Lux</span>
        <nav className="flex gap-4">
          <a href="/legal/privacidade-2026-11-28.txt" className="hover:text-white">Privacidade</a>
          <a href="/legal/termos-2026-11-28.txt" className="hover:text-white">Termos de uso</a>
          <a href="mailto:support@myryra.com" className="hover:text-white">support@myryra.com</a>
        </nav>
      </footer>
    </main>
  );
}
