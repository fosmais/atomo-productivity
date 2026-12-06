import type { LegalDocument } from "./types";

/** Canonical plain-text rendering, used for the content hash recorded with each published version. */
export function legalPlainText(doc: LegalDocument): string {
  const lines = [`# ${doc.title}`, doc.effectiveLabel, ""];
  for (const s of doc.sections) {
    lines.push(`## ${s.title}`, ...s.paragraphs, ...(s.bullets ?? []).map(b => `- ${b}`), "");
  }
  return lines.join("\n");
}
