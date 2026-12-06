import Link from "next/link";
import SubscriptionPanel, { FreePlanAction } from "./subscription-panel";
import FinancialCarePanel from "./financial-care-panel";
import { BILLING_PLANS } from "@/lib/billing/plans";
import MikaHelpDesk from "@/components/mika-help-desk";

// Presentation only. Entitlements still come from BILLING_PLANS + verified subscription on the server.
const details = {
  free: {
    tagline: "Para começar a transformar metas em ação.",
    highlights: ["Jornadas com missões e agenda", "Certificado de progresso verificado", "Dupla de meta", "Retrospectiva do ano"],
  },
  pro: {
    tagline: "Para quem tem uma meta séria pela frente.",
    highlights: ["Tudo do Free", "Modo Concurso: o edital vira plano de estudo", "Meta → Agenda e Plano Realista", "Portfólio de conquistas", "Aulas da MIKA Professora no seu ritmo"],
  },
  premium: {
    tagline: "Para quem quer o máximo da MIKA.",
    highlights: ["Tudo do Pro", "Insights avançados de evolução", "MIKA no WhatsApp (em breve)", "Atendimento prioritário"],
  },
} as const;

const compare: Array<[string, string | boolean, string | boolean, string | boolean]> = [
  ["Interações com a MIKA por dia", "10", "100", "250"],
  ["Jornadas, missões e agenda", true, true, true],
  ["Progresso verificado e certificado", true, true, true],
  ["Dupla de meta e Retrospectiva", true, true, true],
  ["Modo Concurso (leitura do edital)", false, true, true],
  ["Meta → Agenda e Plano Realista", false, true, true],
  ["Portfólio de conquistas", false, true, true],
  ["Insights avançados", false, false, true],
  ["MIKA no WhatsApp", false, false, "Em breve"],
  ["Atendimento", "Padrão", "Padrão", "Prioritário"],
];

const faq: Array<[string, string]> = [
  ["Preciso de cartão para usar o Free?", "Não. O plano Free é gratuito, sem cartão e sem prazo de validade."],
  ["Quando posso assinar o Pro ou o Premium?", "As assinaturas estão em preparação. Quando a contratação abrir, o preço final, as formas de pagamento e as condições aparecerão no checkout, antes de qualquer cobrança."],
  ["Posso cancelar quando quiser?", "Sim. O cancelamento vale para o próximo ciclo, sem multa. Pelo Código de Defesa do Consumidor, você também pode desistir em até 7 dias após a compra, com reembolso integral."],
  ["O que são as MYRAs?", "Pontos virtuais que você ganha ao provar seu progresso. Não têm valor monetário e não podem ser trocadas por dinheiro."],
  ["Meus dados estão seguros?", "Sim. Usamos conexão criptografada, verificação em duas etapas e isolamento de dados por conta, conforme a LGPD. Veja a Política de Privacidade."],
];

function formatPrice(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

const cell = (v: string | boolean) =>
  v === true ? <span aria-label="Incluído" className="text-emerald-300">✓</span>
  : v === false ? <span aria-label="Não incluído" className="text-slate-600">—</span>
  : <span className="text-slate-200">{v}</span>;

export default function PlanosPage() {
  return (
    <main className="min-h-dvh bg-[#08061a] text-white">
      <div className="mx-auto w-full max-w-6xl px-5 py-10">
        <nav className="flex items-center justify-between text-sm">
          <Link href="/journey" className="text-violet-300 hover:text-white">← Voltar</Link>
          <Link href="/" className="font-extrabold tracking-[.3em]">MYRYRA</Link>
        </nav>

        <header className="mt-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.25em] text-violet-300">Planos</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Escolha como quer evoluir.</h1>
          <p className="mx-auto mt-4 max-w-xl text-zinc-300">Comece grátis. Faça upgrade quando suas metas pedirem mais.</p>
          <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-4 py-1.5 text-xs text-amber-100">⏳ Pro e Premium em breve: ainda não há contratação nem cobrança.</p>
        </header>

        <div id="planos" className="mt-12 grid gap-5 md:grid-cols-3">
          {Object.values(BILLING_PLANS).map(plan => {
            const featured = plan.id === "pro";
            return (
              <section key={plan.id} className={`relative flex flex-col rounded-3xl border p-7 ${featured ? "border-violet-400 bg-gradient-to-b from-violet-900/50 to-[#120a2e] shadow-2xl shadow-violet-900/40 md:-mt-3 md:pb-10" : "border-white/10 bg-white/[0.03]"}`}>
                {featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-violet-500 px-3 py-1 text-xs font-semibold">Mais escolhido</span>}
                <h2 className="text-xl font-semibold">{plan.name}</h2>
                <p className="mt-1 min-h-10 text-sm text-zinc-400">{details[plan.id].tagline}</p>
                <p className="mt-6"><span className="text-4xl font-bold">{formatPrice(plan.monthlyPriceCents)}</span><span className="text-sm text-zinc-400"> /mês</span></p>
                <p className="mt-1 text-xs text-violet-200">{plan.aiMessagesPerDay} interações com a MIKA por dia</p>
                <ul className="mt-6 flex-1 space-y-3 text-sm">
                  {details[plan.id].highlights.map(item => <li key={item} className="flex gap-2"><span aria-hidden="true" className="text-emerald-300">✓</span><span className="text-zinc-200">{item}</span></li>)}
                </ul>
                {plan.id === "free" ? <FreePlanAction /> : (
                  <button type="button" disabled aria-label={`Assinatura ${plan.name} em breve`} className={`mt-8 h-12 w-full cursor-not-allowed rounded-xl text-sm font-semibold ${featured ? "bg-violet-500/40 text-white/80" : "border border-white/15 text-zinc-300"}`}>Em breve</button>
                )}
              </section>
            );
          })}
        </div>

        <section aria-labelledby="comparar" className="mt-16">
          <h2 id="comparar" className="text-center text-2xl font-bold">Compare os planos</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-white/[0.04] text-zinc-300"><tr><th className="px-4 py-3 font-medium">Recurso</th><th className="px-4 py-3 text-center font-medium">Free</th><th className="px-4 py-3 text-center font-medium text-violet-200">Pro</th><th className="px-4 py-3 text-center font-medium">Premium</th></tr></thead>
              <tbody>{compare.map(([label, f, p, pr]) => <tr key={label} className="border-t border-white/5"><td className="px-4 py-3 text-zinc-200">{label}</td><td className="px-4 py-3 text-center">{cell(f)}</td><td className="px-4 py-3 text-center">{cell(p)}</td><td className="px-4 py-3 text-center">{cell(pr)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="faq" className="mx-auto mt-16 max-w-3xl">
          <h2 id="faq" className="text-center text-2xl font-bold">Perguntas frequentes</h2>
          <div className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10">
            {faq.map(([q, a]) => (
              <details key={q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<span aria-hidden="true" className="text-violet-300 transition group-open:rotate-45">＋</span></summary>
                <p className="mt-3 text-sm leading-6 text-zinc-300">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-zinc-400">Ficou alguma dúvida? Fale com a MIKA pelo botão “Ajuda MIKA”. Se ela não resolver, ela abre um chamado com o nosso time.</p>
        </section>

        <SubscriptionPanel />
        <FinancialCarePanel />
        <p className="mt-10 text-center text-xs text-zinc-500">Valores em reais, por mês. Consulte os <Link href="/termos" className="underline">Termos de Uso</Link> e a <Link href="/privacidade" className="underline">Política de Privacidade</Link>.</p>
      </div>
      <MikaHelpDesk page="Planos" />
    </main>
  );
}
