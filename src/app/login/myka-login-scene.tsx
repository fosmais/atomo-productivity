"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

export default function MykaLoginScene() {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div aria-label="Conheça a MIKA, sua companheira inteligente" className="relative flex w-full max-w-[460px] flex-col items-start justify-center">
      <div className="pointer-events-none flex items-center gap-4">{imageFailed ? (
        <div role="img" aria-label="MIKA, sua companheira inteligente" className="flex h-[96px] w-[96px] flex-col items-center justify-center rounded-full border border-violet-300/50 bg-violet-900/50 shadow-[0_0_65px_rgba(139,92,246,.35)]">
          <span aria-hidden="true" className="text-4xl">🐈</span>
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
        className="relative h-auto w-[96px] rounded-full bg-violet-500/10 ring-1 ring-violet-400/30"
      />}<span className="text-left"><span className="block text-lg font-extrabold tracking-[.3em] text-white">MYRYRA</span><span className="block text-sm text-violet-200">com a MIKA, sua parceira de metas</span></span></div>
      
      <h2 className="relative mt-10 text-left text-[clamp(2.2rem,3.4vw,3rem)] font-bold leading-tight tracking-tight text-white">Metas que viram agenda. <span className="text-violet-300">Progresso que se prova.</span></h2>
      <ul className="relative mt-8 w-full space-y-4 text-[15px] text-slate-200">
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
