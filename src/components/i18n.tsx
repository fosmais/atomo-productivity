"use client";

import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { LOCALE_COOKIE, normalizeLocale, type Locale } from "@/lib/i18n/locale";
import { translate } from "@/lib/i18n/translate";

const EVENT = "myryra:lang";
function read(): Locale {
  const m = document.cookie.match(/(?:^|;\s*)myryra_lang=([^;]+)/);
  return normalizeLocale(m ? decodeURIComponent(m[1]) : null);
}
function subscribe(cb: () => void) { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); }

/** The current language (Portuguese while the page hydrates, then the saved one). */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, read, () => "pt-BR");
}

/** t("Texto em português", { name }) → the text in the current language. */
export function useT() {
  const locale = useLocale();
  return useCallback((text: string, vars?: Record<string, string | number>) => translate(locale, text, vars), [locale]);
}

/** <T>Texto</T>: usable inside server components too. */
export function T({ children, vars }: { children: string; vars?: Record<string, string | number> }) {
  const t = useT();
  return <>{t(children, vars)}</>;
}

export function setLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  document.documentElement.lang = locale;
  window.dispatchEvent(new Event(EVENT));
  // Remember it on the account too, so scheduled messages (rotinas) come in the same language.
  void import("@/lib/supabase/client").then(({ createClient }) => {
    const client = createClient();
    return client.auth.getSession().then(({ data }) => data.session ? client.auth.updateUser({ data: { locale } }) : null);
  }).catch(() => undefined);
}

/** Keeps <html lang> in sync for screen readers and translators. */
export function LangSync({ children }: { children?: ReactNode }) {
  const locale = useLocale();
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  return <>{children}</>;
}

/** Português / English switch. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  return (
    <div role="group" aria-label={locale === "en" ? "Language" : "Idioma"} className={`inline-flex rounded-full border border-white/15 p-0.5 text-xs ${className}`}>
      {(["pt-BR", "en"] as const).map(l => (
        <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)}
          className={`min-h-8 rounded-full px-3 font-semibold ${locale === l ? "bg-violet-600 text-white" : "text-slate-300 hover:text-white"}`}>
          {l === "en" ? "English" : "Português"}
        </button>
      ))}
    </div>
  );
}
