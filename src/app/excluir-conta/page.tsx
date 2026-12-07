import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import DeleteForm from "./delete-form";

export const metadata: Metadata = { title: "Excluir conta | MYRYRA", description: "Como excluir sua conta MYRYRA e todos os seus dados." };

async function Action() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-sm text-slate-300">Entre na sua conta para excluí-la. Se você não consegue entrar, escreva para <a className="text-violet-200 underline" href="mailto:support@myryra.com?subject=Excluir%20minha%20conta">support@myryra.com</a> a partir do e-mail cadastrado e faremos a exclusão em até 15 dias.</p>
      <Link href="/login?next=%2Fexcluir-conta" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-500">Entrar para excluir</Link>
    </div>
  );
  return <DeleteForm />;
}

/** Public page required by Google Play: explains and performs account deletion. */
export default function ExcluirContaPage() {
  return (
    <main className="min-h-dvh bg-[#070b1a] px-4 py-8 text-white">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/" className="text-sm text-violet-200">← MYRYRA</Link>
        <h1 className="text-2xl font-bold">Excluir sua conta MYRYRA</h1>
        <section className="space-y-2 text-sm text-slate-300">
          <p><strong className="text-white">Como fazer:</strong> no app ou no site, entre na sua conta e abra esta página (também em Minha conta → Conta e segurança → Excluir minha conta). Confirme digitando EXCLUIR.</p>
          <p><strong className="text-white">O que é apagado, na hora:</strong> sua conta e tudo o que você criou — jornadas, missões, aulas, agenda, tarefas, conversas com a MIKA, gostos, convites, avisos e preferências.</p>
          <p><strong className="text-white">O que pode ficar guardado:</strong> se você já pagou algum plano, os registros de pagamento ficam com a processadora de pagamentos (Asaas) pelo prazo exigido pela lei fiscal. A MYRYRA não guarda cópia dos seus dados depois da exclusão.</p>
          <p>Assinatura paga ativa precisa ser cancelada antes, em <Link className="text-violet-200 underline" href="/planos">Planos</Link>.</p>
        </section>
        <Suspense fallback={<p className="text-sm text-slate-400">Carregando...</p>}><Action /></Suspense>
      </div>
    </main>
  );
}
