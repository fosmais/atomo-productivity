import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Public, verifiable progress certificate. Token-only, no session, no personal
// data beyond what the owner opted to show. Not indexed by search engines.
export const metadata: Metadata = {
  title: "Certificado de Progresso | MYRYRA",
  description: "Progresso verificado pela MYRYRA: missões concluídas com avaliação aprovada.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Certificado de Progresso verificado pela MYRYRA",
    description: "Progresso que se prova: missões concluídas com avaliação aprovada.",
    locale: "pt_BR",
    type: "website",
  },
};

type Certificate = {
  display_name: string | null;
  journey_title: string | null;
  verified_missions: number;
  completed_missions: number;
  total_missions: number;
  last_verified_at: string | null;
  issued_at: string;
  content_hash: string;
};

async function loadCertificate(token: string): Promise<Certificate | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await supabase.rpc("myryra_get_public_certificate", { p_token: token });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return data[0] as Certificate;
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

async function CertificateView({ params }: { params: Promise<{ token: string }> }) {
  // Always render at request time: a revoked certificate must disappear immediately,
  // so the certificate data is never served from a prerendered/cached response.
  await connection();
  const { token } = await params;
  const certificate = await loadCertificate(token);
  if (!certificate) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
        <h1 className="text-2xl font-bold">Certificado não encontrado</h1>
        <p className="mt-3 text-sm text-violet-100/80">O link pode estar incorreto ou o certificado foi revogado pela pessoa que o emitiu.</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold hover:bg-violet-500">Conhecer a MYRYRA</Link>
      </div>
    );
  }
  const who = certificate.display_name ?? "Uma pessoa usuária da MYRYRA";
  return (
    <article className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-br from-violet-950 via-[#160d2b] to-[#0c0816] p-8 text-center shadow-[0_0_60px_rgba(217,70,239,0.15)] sm:p-12">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-200">Certificado de Progresso</p>
      <p className="mt-6 text-sm text-violet-200">A MYRYRA certifica que</p>
      <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{who}</h1>
      <p className="mt-4 text-base leading-7 text-violet-100">
        concluiu <strong className="text-amber-200">{certificate.verified_missions} {certificate.verified_missions === 1 ? "missão" : "missões"} com avaliação aprovada</strong>
        {certificate.journey_title ? <> na jornada <strong>“{certificate.journey_title}”</strong></> : null}.
      </p>
      <dl className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl bg-white/5 p-3"><dt className="text-[11px] text-violet-300">Verificadas</dt><dd className="text-xl font-bold">{certificate.verified_missions}</dd></div>
        <div className="rounded-2xl bg-white/5 p-3"><dt className="text-[11px] text-violet-300">Concluídas</dt><dd className="text-xl font-bold">{certificate.completed_missions}</dd></div>
        <div className="rounded-2xl bg-white/5 p-3"><dt className="text-[11px] text-violet-300">Na jornada</dt><dd className="text-xl font-bold">{certificate.total_missions}</dd></div>
      </dl>
      <p className="mt-6 text-xs text-violet-200">
        Emitido em {dateFormat.format(new Date(certificate.issued_at))}
        {certificate.last_verified_at ? <> · última avaliação aprovada em {dateFormat.format(new Date(certificate.last_verified_at))}</> : null}
      </p>
      <p className="mt-2 break-all font-mono text-[10px] text-violet-300/70" title="Código de integridade">Integridade: {certificate.content_hash}</p>
      <p className="mt-6 text-xs leading-5 text-violet-100/80">Na MYRYRA, uma missão só conta quando a pessoa passa na avaliação da MIKA. Este certificado é público por escolha de quem o emitiu e pode ser revogado a qualquer momento.</p>
      <Link href="/" className="mt-8 inline-block rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold hover:bg-violet-500">Quero provar meu progresso também</Link>
    </article>
  );
}

export default function CertificatePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="min-h-screen bg-[#0C0816] px-4 py-10 text-white">
      <header className="mx-auto mb-8 flex max-w-2xl items-center justify-between">
        <Link href="/" className="text-lg font-extrabold tracking-[0.3em]">MYRYRA</Link>
        <span className="text-xs text-violet-300">Metas que viram agenda. Progresso que se prova.</span>
      </header>
      <Suspense fallback={<p className="text-center text-sm text-violet-200">Verificando certificado...</p>}>
        <CertificateView params={params} />
      </Suspense>
    </main>
  );
}
