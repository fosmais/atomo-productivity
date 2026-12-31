import Link from "next/link";

const SIGNUP = "/login?mode=signup&next=%2Fcasa";
const cta = "flex min-h-12 items-center justify-center rounded-xl bg-amber-300 px-6 py-3 text-center font-semibold text-amber-950 hover:bg-amber-200";

const example = [
  { task: "Tirar o lixo", who: "Rafa", when: "Hoje", repeat: "Toda semana", done: true },
  { task: "Lavar a louça", who: "Lia", when: "Hoje", repeat: "Todo dia", done: false },
  { task: "Mercado", who: "Você", when: "Amanhã", repeat: "2 de 4 itens", done: false },
];
// Only what the Casa does today (product rule: never advertise unimplemented features).
const steps = [
  { title: "Cada tarefa com um responsável", text: "Com data e repetição: todo dia ou toda semana." },
  { title: "Um anota, outro compra", text: "A lista de compras é da casa: qualquer pessoa acrescenta e marca o que já pegou." },
  { title: "Fica anotado quem já fez", text: "O histórico mostra quem fez cada tarefa, sem discussão." },
];

/** Casa for who hasn't signed in (videos, search): says what it is before asking for the account. */
export default function OpenCasa() {
  return (
    <main className="min-h-dvh bg-[#070b1a] px-4 pb-16 text-white sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between py-4">
          <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
          <Link href="/login?next=%2Fcasa" className="flex min-h-11 items-center rounded-full border border-white/25 px-4 text-sm font-semibold">Entrar</Link>
        </header>

        <div className="grid items-center gap-8 pt-4 md:grid-cols-2 md:pt-10">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">A casa é de todos. <span className="block text-amber-300">A lista também.</span></h1>
            <p className="mt-4 text-lg text-slate-200">Dividam as tarefas e as compras da casa em um lugar só. Ninguém precisa lembrar de tudo sozinho.</p>
            <Link href={SIGNUP} className={cta + " mt-6 md:w-fit"}>Criar minha casa grátis</Link>
            <p className="mt-3 text-sm text-slate-300">Grátis para até 8 pessoas, sem cartão. Cada pessoa entra com a própria conta.</p>
          </div>

          <div role="img" aria-label="Exemplo de uma casa com três tarefas: tirar o lixo, feita por Rafa; lavar a louça, com Lia; e mercado, com você" className="rounded-3xl border border-white/10 bg-[#15132c] p-4">
            <p className="font-bold">🏠 Exemplo: Nossa casa</p>
            <ul className="mt-3 space-y-2">
              {example.map(x => (
                <li key={x.task} className={`flex items-center gap-3 rounded-xl border p-3 ${x.done ? "border-emerald-300/50" : "border-white/10"}`}>
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-emerald-300/60 font-bold ${x.done ? "bg-emerald-400 text-emerald-950" : ""}`}>{x.done ? "✓" : ""}</span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{x.task}</span>
                    <span className="mt-1 flex flex-wrap gap-1.5 text-xs text-slate-200">
                      {[`👤 ${x.who}`, `📅 ${x.when}`, x.repeat].map(p => <span key={p} className="rounded-full border border-white/15 px-2 py-0.5">{p}</span>)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <section aria-labelledby="casa-como" className="mt-14">
          <h2 id="casa-como" className="text-2xl font-bold">Como funciona</h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-300 font-bold text-amber-950">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-300">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p>🔒 A casa só vê os nomes, as tarefas, as listas e quem já fez. <strong>Seus sonhos, sua agenda e suas finanças continuam só seus.</strong></p>
          <p className="mt-2 text-sm text-slate-300">Recebeu um convite? Abra o link que mandaram para você. <Link href="/privacidade" className="underline">Privacidade</Link></p>
        </section>
        <Link href={SIGNUP} className={cta + " mx-auto mt-8 md:w-fit"}>Criar minha casa grátis</Link>
      </div>
    </main>
  );
}
