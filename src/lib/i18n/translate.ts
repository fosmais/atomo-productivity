import { EN } from "./en";
import { EN_FEATURES } from "./en-features";
import type { Locale } from "./locale";

/**
 * Gettext-style: the Portuguese text is the key. Missing English falls back to Portuguese, so an
 * untranslated screen never breaks. {name}-style placeholders are filled from vars.
 */
export function translate(locale: Locale, text: string, vars?: Record<string, string | number>) {
  const base = locale === "en" ? (EN[text] ?? EN_FEATURES[text] ?? text) : text;
  return vars ? base.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : base;
}
