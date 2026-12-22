import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { hasUnlimitedAccess } from "@/lib/billing/owner-access";
import { PAGE_WIDTH } from "@/components/planet-header";
import TelegramSetup from "./telegram-setup";
import { biggestDrop, mrrCents, pct, sumWeeks, type Funnel } from "@/lib/owner/funnel";

export const metadata: Metadata = { title: "Painel do dono | MYRYRA", robots: { index: false, follow: false } };

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const weekLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

function Bar({ label, n, d }: { label: string; n: number; d: number }) {
  const p = pct(n, d);
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-slate-300">{label}</span><span className="font-semibold">{n}{p !== null ? ` · ${p}%` : ""}</span></div>
      <div className="mt-1 h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-violet-400" style={{ width: `${Math.max(2, p ?? 0)}%` }} /></div>
    </div>
  );
}

async function Content() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?next=%2Fdono");
  const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect("/login");
  // Only owner accounts (MYRYRA_OWNER_EMAILS); everyone else sees a plain 404.
  if (!(await hasUnlimitedAccess(user.id))) notFound();
  const { data, error: rpcError } = await createSupabaseAdmin().rpc("myryra_owner_funnel", { p_weeks: 8 });
  if (rpcError || !data) return <p className="rounded-2xl border border-amber-300/40 p-4 text-sm text-amber-100">Não foi possível carregar o funil agora.</p>;
  const f = data as Funnel;
  const all = sumWeeks(f.weeks);
  const drop = biggestDrop(all);
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-violet-300">Painel do dono</p>
        <h1 className="mt-1 text-2xl font-bold">Como as pessoas usam o MYRYRA</h1>
        <p className="text-xs text-slate-400">Somente contagens, sem dados pessoais · últimas 8 semanas · atualizado {new Date(f.generated_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      </header>
      <TelegramSetup />
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Contas", String(f.totals.users)], ["Ativos em 7 dias", String(f.totals.active_7d)], ["Assinantes", String(f.totals.paying_pro + f.totals.paying_premium)], ["Receita mensal est.", brl(mrrCents(f.totals))]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4"><p className="text-xs text-slate-400">{k}</p><p className="mt-1 text-xl font-bold">{v}</p></div>
        ))}
      </section>
      {f.totals.week2_eligible !== undefined && (
        <section className="space-y-3 rounded-2xl border border-emerald-400/30 bg-[#120f2a] p-4">
          <h2 className="font-semibold">Quem volta na segunda semana</h2>
          <Bar label="Todas as contas com 14 dias ou mais" n={f.totals.week2_returned ?? 0} d={f.totals.week2_eligible} />
          <Bar label="Quem usa com outra pessoa (Casa, Juntos, Dupla)" n={f.totals.together_week2_returned ?? 0} d={f.totals.together_week2_eligible ?? 0} />
          <p className="text-xs text-slate-400">{f.totals.together_people ?? 0} pessoas usam com alguém hoje.{(f.totals.together_week2_eligible ?? 0) < 20 ? " Ainda são poucas para comparar: trate como sinal, não como prova." : ""}</p>
        </section>
      )}
      <section className="space-y-3 rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4">
        <h2 className="font-semibold">Funil (cadastros das últimas 8 semanas)</h2>
        <Bar label="Cadastros" n={all.signups} d={all.signups} />
        <Bar label="Criaram a 1ª jornada" n={all.journey} d={all.signups} />
        <Bar label="Provaram a 1ª missão" n={all.mission} d={all.signups} />
        <Bar label="Fizeram uma aula" n={all.lesson} d={all.signups} />
        <Bar label="Voltaram no dia 7 (de quem já tem 7 dias)" n={all.d7} d={all.d7_eligible} />
        <Bar label="Assinaram" n={all.paid} d={all.signups} />
        {drop && <p className="rounded-xl bg-fuchsia-500/10 p-3 text-sm text-fuchsia-100">Maior perda: <strong>{drop.step}</strong> ({drop.lost}% ficam pelo caminho). É aqui que vale agir primeiro.</p>}
      </section>
      <section className="rounded-2xl border border-violet-400/25 bg-[#120f2a] p-4">
        <h2 className="mb-2 font-semibold">Por semana de cadastro</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead className="text-slate-400"><tr><th className="py-1">Semana</th><th>Cadastros</th><th>Jornada</th><th>Missão</th><th>Aula</th><th>Dia 7</th><th>Assinou</th></tr></thead>
            <tbody>
              {f.weeks.map(w => (
                <tr key={w.week} className="border-t border-white/10">
                  <td className="py-1.5">{weekLabel(w.week)}</td><td>{w.signups}</td>
                  <td>{pct(w.journey, w.signups) ?? "—"}%</td><td>{pct(w.mission, w.signups) ?? "—"}%</td><td>{pct(w.lesson, w.signups) ?? "—"}%</td>
                  <td>{w.d7_eligible ? `${pct(w.d7, w.d7_eligible)}%` : "—"}</td><td>{pct(w.paid, w.signups) ?? "—"}%</td>
                </tr>
              ))}
              {f.weeks.length === 0 && <tr><td colSpan={7} className="py-3 text-slate-400">Ainda sem cadastros no período.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function OwnerPage() {
  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-12 pt-6 text-white sm:px-6">
      <div className={PAGE_WIDTH}><Suspense fallback={<p className="text-sm text-slate-400">Carregando...</p>}><Content /></Suspense></div>
    </main>
  );
}
