/** Language practice helpers (pure). */
const LANGS: [RegExp, string, string][] = [
  [/ingl[eê]s|english/i, "en-US", "inglês"], [/espanhol|spanish|castelhano/i, "es-ES", "espanhol"],
  [/italiano|italian/i, "it-IT", "italiano"], [/franc[eê]s|french/i, "fr-FR", "francês"],
  [/alem[aã]o|german/i, "de-DE", "alemão"], [/japon[eê]s|japanese/i, "ja-JP", "japonês"],
  [/mandarim|chin[eê]s/i, "zh-CN", "mandarim"], [/coreano|korean/i, "ko-KR", "coreano"],
  [/russo|russian/i, "ru-RU", "russo"], [/libras/i, "", ""],
];

/** Target language of a lesson topic, e.g. "cumprimentos em italiano" → it-IT. */
export function detectLanguage(topic: string): { code: string; name: string } | null {
  for (const [re, code, name] of LANGS) if (re.test(topic)) return code ? { code, name } : null;
  return null;
}

/** Short phrases to practice: text in quotes or bold, 1–12 words, up to 5. */
const SCRIPT: Record<string, RegExp> = {
  "zh-CN": /[\u3400-\u9fff]/, "ja-JP": /[\u3040-\u30ff\u3400-\u9fff]/, "ko-KR": /[\uac00-\ud7af]/, "ru-RU": /[\u0400-\u04ff]/,
};

/** Short phrases to practice. For non-Latin languages only phrases written in that script count (so "olá" is never practiced as Mandarin). */
export function extractPhrases(text: string, langCode?: string): string[] {
  const found = new Set<string>();
  const re = /\*\*([^*\n]{2,80})\*\*|“([^”\n]{2,80})”|"([^"\n]{2,80})"|«([^»\n]{2,80})»/g;
  for (const m of text.matchAll(re)) {
    const phrase = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? "").replace(/[:：]$/, "").trim();
    const words = phrase.split(/\s+/).length;
    const script = langCode ? SCRIPT[langCode] : undefined;
    if (phrase && words <= 12 && /[\p{L}]/u.test(phrase) && (!script || script.test(phrase))) found.add(phrase);
    if (found.size >= 5) break;
  }
  return [...found];
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();

/** Similarity 0..1 between what was said and the target (character-level, spaces ignored, so "buon giorno" ≈ "Buongiorno"). */
export function similarity(said: string, target: string): number {
  const a = [...norm(said).replace(/ /g, "")], b = [...norm(target).replace(/ /g, "")];
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.max(0, 1 - prev[b.length] / Math.max(a.length, b.length));
}
