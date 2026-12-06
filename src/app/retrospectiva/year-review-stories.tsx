"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { YearReview } from "@/lib/journey/year-review";

type Slide = { kicker: string; big: string; text: string };

function slidesFor(r: YearReview): Slide[] {
  if (r.isEmpty) return [
    { kicker: `Retrospectiva ${r.year}`, big: "Página em branco", text: "Ainda não há missões neste ano. Sem problema: o melhor capítulo começa agora." },
  ];
  const s: Slide[] = [
    { kicker: `Retrospectiva ${r.year}`, big: "Seu ano provado", text: "Nada de dias seguidos abrindo o app. Aqui conta o que você realmente fez." },
    { kicker: "Você concluiu", big: String(r.missionsCompleted), text: r.missionsCompleted === 1 ? "missão neste ano." : "missões neste ano." },
  ];
  if (r.missionsVerified > 0) s.push({ kicker: "E provou", big: String(r.missionsVerified), text: `${r.missionsVerified === 1 ? "missão aprovada" : "missões aprovadas"} na avaliação da MIKA. Evolução de verdade.` });
  if (r.longestWeekStreak > 1) s.push({ kicker: "Sua maior sequência", big: `${r.longestWeekStreak} semanas`, text: "seguidas avançando. Constância vence talento." });
  if (r.bestMonth) s.push({ kicker: "Seu melhor mês", big: r.bestMonth.label, text: `${r.bestMonth.completed} ${r.bestMonth.completed === 1 ? "missão concluída" : "missões concluídas"}.` });
  if (r.topJourney) s.push({ kicker: "A jornada que mais avançou", big: r.topJourney.title, text: `${r.topJourney.completed} ${r.topJourney.completed === 1 ? "passo" : "passos"} dados.` });
  if (r.lessons > 0) s.push({ kicker: "Aulas com a MIKA", big: String(r.lessons), text: r.lessons === 1 ? "aula no seu ritmo." : "aulas no seu ritmo." });
  if (r.buddies > 0 || r.certificates > 0) s.push({ kicker: "Você não caminhou só", big: `${r.buddies} · ${r.certificates}`, text: `${r.buddies === 1 ? "dupla de meta" : "duplas de meta"} e ${r.certificates === 1 ? "certificado emitido" : "certificados emitidos"}.` });
  s.push({ kicker: "Seu perfil do ano", big: r.persona.title, text: r.persona.line });
  return s;
}

export default function YearReviewStories() {
  const [review, setReview] = useState<YearReview | null>(null);
  const [state, setState] = useState<"loading" | "login" | "error" | "ready">("loading");
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/retrospectiva", { cache: "no-store" })
      .then(async r => ({ status: r.status, data: await r.json().catch(() => null) }))
      .then(({ status, data }) => {
        if (!alive) return;
        if (status === 401) setState("login");
        else if (data?.review) { setReview(data.review as YearReview); setState("ready"); }
        else setState("error");
      })
      .catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, []);

  const slides = review ? slidesFor(review) : [];
  const last = index >= slides.length - 1;

  async function share() {
    if (!review) return;
    setSharing(true); setNote(null);
    try {
      const response = await fetch(`/api/retrospectiva/card?ano=${review.year}`, { cache: "no-store" });
      if (!response.ok) throw new Error("card");
      const blob = await response.blob();
      const file = new File([blob], `myryra-retrospectiva-${review.year}.png`, { type: "image/png" });
      const text = `Meu ano provado na MYRYRA: ${review.missionsCompleted} missões concluídas, ${review.missionsVerified} aprovadas. myryra.com`;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
        URL.revokeObjectURL(url);
        setNote("Imagem salva. Agora é só postar nos stories ou mandar no WhatsApp.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNote("Não foi possível gerar a imagem agora. Tente de novo em instantes.");
    } finally { setSharing(false); }
  }

  const shell = "relative mx-auto flex min-h-dvh max-w-md flex-col bg-gradient-to-b from-[#2a1060] via-[#120a2e] to-[#08061a] px-6 pb-10 pt-6 text-white";

  if (state !== "ready" || !review) return (
    <main className={shell}>
      <p className="text-sm font-extrabold tracking-[.3em] text-violet-300">MYRYRA</p>
      <div className="my-auto text-center">
        {state === "loading" && <p className="text-violet-200">Preparando sua retrospectiva...</p>}
        {state === "login" && <><h1 className="text-3xl font-bold">Sua retrospectiva está pronta</h1><p className="mt-3 text-violet-200">Entre para ver o seu ano provado.</p><Link href="/login?next=%2Fretrospectiva" className="mt-6 inline-block rounded-xl bg-violet-600 px-6 py-3 font-semibold">Entrar</Link></>}
        {state === "error" && <><h1 className="text-2xl font-bold">Não deu para carregar agora</h1><p className="mt-3 text-violet-200">Tente de novo em instantes.</p><Link href="/journey" className="mt-6 inline-block rounded-xl border border-violet-400/40 px-6 py-3 font-semibold">Voltar para a Jornada</Link></>}
      </div>
    </main>
  );

  const slide = slides[Math.min(index, slides.length - 1)];
  return (
    <main className={shell}>
      <div className="flex gap-1" aria-hidden="true">
        {slides.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-white" : "bg-white/20"}`} />)}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm font-extrabold tracking-[.3em] text-violet-300">MYRYRA</p>
        <Link href="/journey" aria-label="Fechar retrospectiva" className="rounded-lg px-2 py-1 text-violet-200 hover:bg-white/10">✕</Link>
      </div>

      <button type="button" onClick={() => !last && setIndex(i => i + 1)} className="my-auto block w-full text-left" aria-label={last ? undefined : "Próximo"}>
        <p className="text-sm font-semibold uppercase tracking-[.2em] text-violet-300">{slide.kicker}</p>
        <p className="mt-3 break-words text-[clamp(2.5rem,13vw,4.5rem)] font-extrabold leading-[1.05] text-orange-200">{slide.big}</p>
        <p className="mt-4 text-lg leading-relaxed text-violet-100">{slide.text}</p>
      </button>

      <div className="space-y-3">
        {last ? (
          <>
            <button type="button" disabled={sharing} onClick={() => void share()} className="h-12 w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold disabled:opacity-50">{sharing ? "Gerando imagem..." : "Compartilhar meu ano"}</button>
            <Link href="/journey" className="block h-12 w-full rounded-xl border border-white/20 text-center font-semibold leading-[3rem]">{review.isEmpty ? "Criar minha primeira jornada" : "Definir a meta do próximo ano"}</Link>
          </>
        ) : (
          <div className="flex gap-3">
            {index > 0 && <button type="button" onClick={() => setIndex(i => i - 1)} className="h-12 flex-1 rounded-xl border border-white/20 font-semibold">Voltar</button>}
            <button type="button" onClick={() => setIndex(i => i + 1)} className="h-12 flex-[2] rounded-xl bg-white/90 font-semibold text-slate-900">Continuar</button>
          </div>
        )}
        {note && <p role="status" className="text-center text-sm text-violet-100">{note}</p>}
      </div>
    </main>
  );
}
