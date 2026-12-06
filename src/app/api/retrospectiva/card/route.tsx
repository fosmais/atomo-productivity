import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { noStore, requireUser } from "@/lib/supabase/route-auth";
import { loadYearReview, reviewYearFromQuery } from "@/lib/journey/year-review-data";

// Story-sized (1080x1920) share image. Only numbers and the persona: no titles, names or agenda.
export async function GET(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;
  const year = reviewYearFromQuery(new URL(request.url).searchParams.get("ano"));
  const r = await loadYearReview(auth.supabase, auth.user.id, year);
  if (!r) return NextResponse.json({ error: "Retrospectiva indisponível agora." }, { status: 503, headers: noStore });
  const stats: Array<[string, string]> = [
    [String(r.missionsCompleted), "missões concluídas"],
    [String(r.missionsVerified), "com avaliação aprovada"],
    [String(r.longestWeekStreak), r.longestWeekStreak === 1 ? "semana seguida" : "semanas seguidas"],
    [String(r.myraEarned), "MYRAs conquistadas"],
  ];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "110px 90px", color: "white",
        background: "linear-gradient(160deg, #2a1060 0%, #120a2e 55%, #08061a 100%)", fontFamily: "sans-serif" }}>
        <div style={{ fontSize: 40, letterSpacing: 14, fontWeight: 800, color: "#c4b5fd" }}>MYRYRA</div>
        <div style={{ marginTop: 80, fontSize: 44, color: "#ddd6fe" }}>{`Meu ano provado · ${r.year}`}</div>
        <div style={{ marginTop: 20, fontSize: 96, fontWeight: 800, lineHeight: 1.05 }}>{r.persona.title}</div>
        <div style={{ marginTop: 28, fontSize: 38, color: "#cbd5e1", lineHeight: 1.35 }}>{r.persona.line}</div>
        <div style={{ marginTop: 90, display: "flex", flexDirection: "column", gap: 34 }}>
          {stats.map(([n, label]) => (
            <div key={label} style={{ display: "flex", alignItems: "baseline", gap: 28 }}>
              <div style={{ fontSize: 120, fontWeight: 800, color: "#fdba74" }}>{n}</div>
              <div style={{ fontSize: 44, color: "#e9d5ff" }}>{label}</div>
            </div>
          ))}
        </div>
        {r.bestMonth && <div style={{ marginTop: 60, fontSize: 40, color: "#ddd6fe" }}>{`Melhor mês: ${r.bestMonth.label}`}</div>}
        <div style={{ marginTop: "auto", fontSize: 36, color: "#a78bfa" }}>Metas que viram agenda. Progresso que se prova. · myryra.com</div>
      </div>
    ),
    { width: 1080, height: 1920, headers: { "Cache-Control": "private, no-store" } },
  );
}
