// Idioma do MYRYRA: português (padrão) ou inglês. Guardado num cookie, para servidor e navegador saberem.
export type Locale = "pt-BR" | "en";
export const LOCALES: { id: Locale; label: string }[] = [{ id: "pt-BR", label: "Português" }, { id: "en", label: "English" }];
export const LOCALE_COOKIE = "myryra_lang";

export const normalizeLocale = (v: unknown): Locale => (typeof v === "string" && v.toLowerCase().startsWith("en") ? "en" : "pt-BR");

/** From a Cookie header (route handlers): the chosen language, else Portuguese. */
export function localeFromCookieHeader(header: string | null | undefined): Locale {
  const m = (header ?? "").match(/(?:^|;\s*)myryra_lang=([^;]+)/);
  return normalizeLocale(m ? decodeURIComponent(m[1]) : null);
}
export const localeFromRequest = (request: Request) => localeFromCookieHeader(request.headers.get("cookie"));

/** One line for AI instructions: answer in the person's language. */
export const aiLanguageRule = (locale: Locale) => locale === "en"
  ? "LANGUAGE: The person uses MYRYRA in English. Write every text you return (answers, messages, titles, missions, lessons, JSON text fields) in natural, simple English, overriding any earlier instruction to write in Portuguese. Keep product names (MYRYRA, MIKA, MYRAs). Follow every other rule above; for a crisis, give the 988 Suicide & Crisis Lifeline (US) or the local emergency number instead of CVV/SAMU when the person is not in Brazil."
  : "";
