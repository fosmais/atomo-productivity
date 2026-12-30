import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { T } from "@/components/i18n";
import StepCard, { type Step } from "@/components/step-card";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { validStepToken } from "@/lib/steps/rules";

export const metadata: Metadata = { title: "Seu lembrete | MYRYRA", robots: { index: false, follow: false }, referrer: "no-referrer" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { id } = await params, { t } = await searchParams;
  if (!uuid.test(id)) notFound();
  const token = validStepToken(id, t, process.env.PUSH_CRON_SECRET ?? "") ? (t as string) : null;
  let owner: string | null = null;
  if (!token) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const assurance = user ? await supabase.auth.mfa.getAuthenticatorAssuranceLevel() : null;
    if (!user || !assurance || assurance.error || (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2")) redirect(`/login?next=${encodeURIComponent(`/passo/${id}`)}`);
    owner = user.id;
  }
  let q = createSupabaseAdmin().from("myryra_steps").select("id,status,events!inner(title,starts_at,deleted_at)").eq("id", id).is("events.deleted_at", null);
  if (owner) q = q.eq("owner_id", owner);
  const { data } = await q.maybeSingle();
  if (!data) return <div className="text-center"><h1 className="text-2xl font-bold"><T>{"Este compromisso não existe mais."}</T></h1><Link href="/hoje" className="mt-4 inline-flex min-h-11 items-center text-violet-200 underline"><T>{"Ir para o meu dia"}</T></Link></div>;
  const e = data.events as unknown as { title: string; starts_at: string };
  const step: Step = { id, title: e.title, startsAt: e.starts_at, status: data.status as Step["status"] };
  return <>
    <img src="/mika-288.webp" alt="MIKA" width={64} height={64} className="h-16 w-16 object-contain" />
    <StepCard step={step} token={token} page />
    <div className="mt-auto border-t border-white/15 pt-4">
      <h2 className="text-lg font-semibold"><T>{"Quer ir mais longe?"}</T></h2>
      <p className="mt-1 text-[15px] text-slate-300"><T>{"Conte um sonho, e eu divido em passos deste tamanho."}</T></p>
      <Link href="/journey" className="inline-flex min-h-11 items-center font-medium text-violet-200 underline"><T>{"Planejar um sonho"}</T></Link>
    </div>
  </>;
}

export default function StepPage(props: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <main className="min-h-dvh bg-[#070b1a] px-5 pb-7 pt-10 text-white"><div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-md flex-col gap-6"><Suspense fallback={null}><Content {...props} /></Suspense></div></main>;
}
