"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

export default function MykaLoginScene() {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div aria-label="Conheça a MIKA, sua companheira inteligente" className="relative mx-auto flex w-full max-w-[430px] flex-col items-center justify-center">
      <div className="pointer-events-none flex w-full justify-center">{imageFailed ? (
        <div role="img" aria-label="MIKA, sua companheira inteligente" className="flex h-[210px] w-[210px] flex-col items-center justify-center rounded-full border border-violet-300/50 bg-violet-900/50 shadow-[0_0_65px_rgba(139,92,246,.35)]">
          <span aria-hidden="true" className="text-6xl">🐈</span>
          <span className="mt-2 text-xl font-bold tracking-[.3em] text-violet-100">MIKA</span>
          <span className="text-xs font-semibold text-orange-300">1618</span>
        </div>
      ) : <Image
        src="/myka-transparente.png"
        alt="MIKA, gata roxa com círculo laranja e medalha 1618"
        width={1240}
        height={1240}
        priority
        unoptimized
        onError={() => setImageFailed(true)}
        sizes="(max-width: 1024px) 80vw, 250px"
        className="relative h-auto w-full max-w-[180px]"
      />}</div>
      <p className="relative mt-6 text-xs font-semibold tracking-[.25em] text-violet-300">MYRYRA · COM A MIKA</p>
      <h2 className="relative mt-3 text-center text-[clamp(2rem,3vw,2.6rem)] font-bold leading-tight tracking-tight text-white">Metas que viram agenda. <span className="text-violet-300">Progresso que se prova.</span></h2>
      <ul className="relative mt-8 w-full max-w-[380px] space-y-4 text-[15px] text-slate-200">
        {[
          ["🎯", "Diga sua meta", "a MIKA monta a jornada com missões."],
          ["📅", "Vira agenda", "cada passo ganha hora no seu dia, com sua aprovação."],
          ["✅", "Progresso verificado", "só conta quando você passa na avaliação."],
        ].map(([icon, title, text]) => (
          <li key={title} className="flex gap-3"><span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06]">{icon}</span><span><strong className="text-white">{title}:</strong> {text}</span></li>
        ))}
      </ul>
      <Link href="/#como-funciona" className="relative mt-8 inline-flex items-center gap-2 rounded-xl border border-violet-400/40 px-5 py-3 text-sm font-semibold text-violet-100 hover:bg-violet-500/10">Conheça como a MYRYRA funciona →</Link>
    </div>
  );
}
