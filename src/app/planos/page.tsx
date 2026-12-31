import { T } from "@/components/i18n";
import Link from "next/link";
import SubscriptionPanel from "./subscription-panel";
import PricingCards from "./pricing-cards";
import FinancialCarePanel from "./financial-care-panel";
import { BILLING_PLANS } from "@/lib/billing/plans";
import MikaHelpDesk from "@/components/mika-help-desk";

// Presentation only. Entitlements still come from BILLING_PLANS + verified subscription on the server.
// Free brings people together, Pro is more dreams, Premium is the MIKA doing more. Only what exists today is listed
// ("em breve" items and the unused areas left this page on 22/12/2026).
const details = {
  free: {
    tagline: "Para combinar com a turma e tirar o primeiro sonho do papel.",
    highlights: ["Tá combinado: ache a data do grupo pelo WhatsApp", "Casa: tarefas divididas entre até 8 pessoas", "Agenda e tarefas", "1 sonho ativo, com missões e aulas da MIKA", "Dupla de meta com 1 pessoa"],
  },
  pro: {
    tagline: "Para quem tem vários sonhos em andamento.",
    highlights: ["Tudo do Free", "Até 5 sonhos ativos ao mesmo tempo", "10x mais conversa com a MIKA", "Plano montado a partir de documento (ex.: edital)", "Dupla de meta com até 3 pessoas"],
  },
  premium: {
    tagline: "Para quem quer a MIKA fazendo mais por você.",
    highlights: ["Tudo do Pro", "Simulador de Futuros: veja quando cada sonho chega em cada ritmo", "Sonhos ativos ilimitados", "25x mais conversa com a MIKA", "Até 10 rotinas inteligentes: a MIKA faz sozinha e avisa você", "Atendimento prioritário"],
  },
} as const;

const compare: Array<[string, string | boolean, string | boolean, string | boolean]> = [
  ["Tá combinado (grupos de até 20 pessoas)", true, true, true],
  ["Casa com até 8 pessoas", true, true, true],
  ["Agenda e tarefas", true, true, true],
  ["Missões e aulas da MIKA", true, true, true],
  ["Sonhos ativos ao mesmo tempo", "1", "Até 5", "Ilimitados"],
  ["Conversas com a MIKA por dia", "10", "100", "250"],
  ["Pessoas na dupla de meta (por sonho)", "1", "Até 3", "Até 3"],
  ["Plano a partir de documento (ex.: edital)", false, true, true],
  ["Rotinas inteligentes ligadas", "1", "Até 5", "Até 10"],
  ["Simulador de Futuros", false, false, true],
  ["Atendimento", "Padrão", "Padrão", "Prioritário"],
];

const faq: Array<[string, string]> = [
  ["O Tá combinado é grátis mesmo?", "Sim, para quem cria e para quem responde. Os convidados não precisam de conta. Você pode ter até 5 combinados abertos ao mesmo tempo."],
  ["Preciso de cartão para usar o Free?", "Não. O plano Free é gratuito, sem cartão e sem prazo de validade."],
  ["A MYRYRA serve para qualquer meta?", "Sim. Concurso, faculdade, um idioma, abrir uma ONG ou um negócio, correr uma maratona, escrever um livro: a MIKA monta o plano para o seu sonho, seja ele qual for. Os planos pagos mudam quanto a MIKA faz por você, não o tipo de meta."],
  ["O que acontece se eu cancelar com mais sonhos do que o Free permite?", "Nada se perde. Seus sonhos e seu progresso continuam salvos; você mantém 1 ativo e pode pausar ou retomar os outros quando quiser."],
  ["Quais formas de pagamento são aceitas?", "Pix, cartão de crédito e boleto, na página segura do Asaas, nosso intermediador de pagamentos. A MYRYRA não recebe os dados do seu cartão."],
  ["Como funciona o plano anual?", "Você paga 10 meses e usa 12 (2 meses grátis). A renovação é anual e você pode cancelar a qualquer momento; o acesso continua até o fim do período pago."],
  ["Posso cancelar quando quiser?", "Sim. O cancelamento vale para o próximo ciclo, sem multa. Pelo Código de Defesa do Consumidor, você também pode desistir em até 7 dias após a compra, com reembolso integral."],
  ["O que são as MYRAs?", "Pontos virtuais que você ganha ao provar seu progresso. Não têm valor monetário e não podem ser trocadas por dinheiro."],
  ["Meus dados estão seguros?", "Sim. Usamos conexão criptografada, verificação em duas etapas e isolamento de dados por conta, conforme a LGPD. Veja a Política de Privacidade."],
];

const cell = (v: string | boolean) =>
  v === true ? <span aria-label="Incluído" className="text-emerald-300">✓</span>
  : v === false ? <span aria-label="Não incluído" className="text-slate-600">—</span>
  : <span className="text-slate-200"><T>{v}</T></span>;

export default function PlanosPage() {
  const checkoutOpen = process.env.BILLING_CHECKOUT_ENABLED === "true";
  return (
    <main className="min-h-dvh bg-[#08061a] text-white">
      <div className="mx-auto w-full max-w-6xl px-5 py-10">
        <nav className="flex items-center justify-between text-sm">
          <Link href="/journey" className="text-violet-300 hover:text-white"><T>{"← Voltar"}</T></Link>
          <Link href="/" className="font-extrabold tracking-[.3em]"><T>{"MYRYRA"}</T></Link>
        </nav>

        <header className="mt-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[.25em] text-violet-300"><T>{"Planos"}</T></p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl"><T>{"Escolha como quer evoluir."}</T></h1>
          <p className="mx-auto mt-4 max-w-xl text-zinc-300"><T>{"Comece grátis. Faça upgrade quando suas metas pedirem mais."}</T></p>
          {!checkoutOpen && <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-4 py-1.5 text-xs text-amber-100"><T>{"⏳ Pro e Premium em breve: ainda não há contratação nem cobrança."}</T></p>}
        </header>

        <PricingCards plans={Object.values(BILLING_PLANS).map(p => ({ id: p.id, name: p.name, monthlyPriceCents: p.monthlyPriceCents, yearlyPriceCents: p.yearlyPriceCents, aiMessagesPerDay: p.aiMessagesPerDay }))} details={details} checkoutOpen={checkoutOpen} />

        <section aria-labelledby="comparar" className="mt-16">
          <h2 id="comparar" className="text-center text-2xl font-bold"><T>{"Compare os planos"}</T></h2>
          <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
            {/* Fits a 360px phone: the three plans are always visible side by side (no sideways scroll). */}
            <table className="w-full table-fixed text-left text-xs sm:text-sm">
              <colgroup><col className="w-[43%] sm:w-auto" /><col /><col /><col /></colgroup>
              <thead className="bg-white/[0.04] text-zinc-300"><tr><th className="px-2.5 py-3 font-medium sm:px-4"><T>{"Recurso"}</T></th><th className="px-1 py-3 text-center font-medium sm:px-4"><T>{"Free"}</T></th><th className="px-1 py-3 text-center font-medium text-violet-200 sm:px-4"><T>{"Pro"}</T></th><th className="px-1 py-3 text-center font-medium sm:px-4"><T>{"Premium"}</T></th></tr></thead>
              <tbody>{compare.map(([label, f, p, pr]) => <tr key={label} className="border-t border-white/5"><td className="break-words px-2.5 py-3 leading-snug text-zinc-200 sm:px-4"><T>{label}</T></td><td className="break-words px-1 py-3 text-center leading-snug sm:px-4">{cell(f)}</td><td className="break-words px-1 py-3 text-center leading-snug sm:px-4">{cell(p)}</td><td className="break-words px-1 py-3 text-center leading-snug sm:px-4">{cell(pr)}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="faq" className="mx-auto mt-16 max-w-3xl">
          <h2 id="faq" className="text-center text-2xl font-bold"><T>{"Perguntas frequentes"}</T></h2>
          <div className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10">
            {faq.map(([q, a]) => (
              <details key={q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium"><T>{q}</T><span aria-hidden="true" className="text-violet-300 transition group-open:rotate-45">＋</span></summary>
                <p className="mt-3 text-sm leading-6 text-zinc-300"><T>{a}</T></p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-zinc-400"><T>{"Ficou alguma dúvida? Fale com a MIKA pelo botão “Ajuda MIKA”. Se ela não resolver, ela abre um chamado com o nosso time."}</T></p>
        </section>

        <SubscriptionPanel />
        <FinancialCarePanel />
        <p className="mt-10 text-center text-xs text-zinc-500"><T>{"Valores em reais, por mês. Consulte os"}</T> <Link href="/termos" className="underline"><T>{"Termos de Uso"}</T></Link> e a <Link href="/privacidade" className="underline"><T>{"Política de Privacidade"}</T></Link>. <Link href="/reembolso" className="underline"><T>{"Política de Reembolso"}</T></Link>.</p>
      </div>
      <MikaHelpDesk page="Planos" />
    </main>
  );
}
