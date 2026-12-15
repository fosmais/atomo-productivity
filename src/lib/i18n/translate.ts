import { EN } from "./en";
import type { Locale } from "./locale";

/**
 * Gettext-style: the Portuguese text is the key. Missing English falls back to Portuguese, so an
 * untranslated screen never breaks. {name}-style placeholders are filled from vars.
 */
export function translate(locale: Locale, text: string, vars?: Record<string, string | number>) {
  const base = locale === "en" ? (EN[text] ?? text) : text;
  return vars ? base.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : base;
}
