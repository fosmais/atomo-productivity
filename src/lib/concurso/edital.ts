// Modo Concurso — validation of the edital extraction. The model output is untrusted data:
// we keep only bounded, plain-text fields and never let it set owner, status or rewards.
export type ConcursoSubject = { name: string; weight: number; topics: string[] };
export type ConcursoEdital = { contest: string; role: string | null; board: string | null; examDate: string | null; subjects: ConcursoSubject[] };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

function validDate(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(v + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

export function validateEditalExtraction(raw: unknown): ConcursoEdital {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Extração inválida.");
  const r = raw as Record<string, unknown>;
  const contest = clean(r.contest, 90);
  if (!contest) throw new Error("Não encontrei o nome do concurso no edital.");
  const list = Array.isArray(r.subjects) ? r.subjects : [];
  const seen = new Set<string>();
  const subjects: ConcursoSubject[] = [];
  for (const item of list.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const name = clean(s.name, 60);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const w = Number(s.weight);
    const weight = Number.isFinite(w) ? Math.min(10, Math.max(1, Math.round(w))) : 1;
    const topics = (Array.isArray(s.topics) ? s.topics : []).map(t => clean(t, 80)).filter(Boolean).slice(0, 15);
    subjects.push({ name, weight, topics });
    if (subjects.length === 20) break;
  }
  if (subjects.length === 0) throw new Error("Não encontrei as matérias do conteúdo programático.");
  return { contest, role: clean(r.role, 80) || null, board: clean(r.board, 40) || null, examDate: validDate(r.examDate), subjects };
}
