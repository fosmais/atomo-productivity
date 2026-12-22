/** "Captura Inteligente": free text → task drafts, telling the person about every line that did not make it. Pure. */
export const MAX_DRAFTS = 10;
export type ParsedDraft = { title: string; dueDate: string | null; badDate: string | null };
export type SkippedLine = { line: number; text: string; reason: "limit" | "repeated" | "too_long" | "no_text" };

const tidy = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[,.]$/, "");

export function extractDate(title: string, dayAhead: (offset: number) => string): ParsedDraft {
  const relative = /(^|[\s,;])(hoje|amanhã|amanha)(?=$|[\s,;.!?])/i.exec(title);
  if (relative) return { title: tidy(title.replace(relative[0], relative[1] || "")), dueDate: dayAhead(/^hoje$/i.test(relative[2]) ? 0 : 1), badDate: null };
  const explicit = /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(title);
  if (!explicit) return { title, dueDate: null, badDate: null };
  const candidate = `${explicit[3]}-${explicit[2]}-${explicit[1]}`;
  const date = new Date(candidate + "T00:00:00Z");
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === candidate) return { title: tidy(title.replace(explicit[0], "")), dueDate: candidate, badDate: null };
  return { title, dueDate: null, badDate: explicit[0] }; // 31/02/2027: the text stays, and the card warns
}

export function parseDrafts(text: string, dayAhead: (offset: number) => string): { drafts: ParsedDraft[]; skipped: SkippedLine[] } {
  const seen = new Set<string>();
  const drafts: ParsedDraft[] = [], skipped: SkippedLine[] = [];
  let line = 0;
  for (const part of text.split(/[\n;]+/)) {
    const raw = part.trim().replace(/^(?:[-•*]\s+|\d+[.)]\s+)/, "").trim();
    if (!raw) continue;
    line++;
    const skip = (reason: SkippedLine["reason"]) => skipped.push({ line, text: raw.length > 60 ? `${raw.slice(0, 60)}…` : raw, reason });
    const draft = extractDate(raw, dayAhead);
    if (!/[\p{L}\p{N}]/u.test(draft.title)) { skip("no_text"); continue; }
    if (draft.title.length > 200) { skip("too_long"); continue; }
    const key = `${draft.title.toLocaleLowerCase("pt-BR")}|${draft.dueDate ?? ""}`;
    if (seen.has(key)) { skip("repeated"); continue; }
    if (drafts.length === MAX_DRAFTS) { skip("limit"); continue; }
    seen.add(key);
    drafts.push(draft);
  }
  return { drafts, skipped };
}
export const SKIP_REASON: Record<SkippedLine["reason"], string> = { limit: `passou do limite de ${MAX_DRAFTS}`, repeated: "repetida", too_long: "tem mais de 200 caracteres", no_text: "sem texto" };
