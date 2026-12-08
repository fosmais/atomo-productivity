"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Study = { lessons: number; reviews: number; lastTopic: string | null };

/** What the person studied with the MIKA for this dream (Ensina → Planeja). */
export default function JourneyStudy({ journeyId, journeyTitle }: { journeyId: string; journeyTitle: string }) {
  const [study, setStudy] = useState<Study | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/journeys/study?journeyId=${encodeURIComponent(journeyId)}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() : null).then(j => { if (alive) setStudy(j && typeof j.lessons === "number" ? j : null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [journeyId]);
  if (!study) return null;
  const topic = study.lastTopic ?? journeyTitle;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-300/25 bg-emerald-500/[0.07] p-3 text-sm">
      <span aria-hidden="true" className="text-lg">📚</span>
      <span className="min-w-0 flex-1">
        {study.lessons > 0
          ? <><strong>{study.lessons} aula{study.lessons > 1 ? "s" : ""}</strong> e <strong>{study.reviews} revis{study.reviews === 1 ? "ão" : "ões"}</strong> neste sonho</>
          : <>Estude este sonho com a MIKA: aulas curtas no seu ritmo</>}
      </span>
      <Link href={`/mika-professora?topic=${encodeURIComponent(topic)}`} className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400">{study.lessons > 0 ? "Continuar estudando" : "Começar uma aula"}</Link>
    </div>
  );
}
