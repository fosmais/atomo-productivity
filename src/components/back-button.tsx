"use client";

import { useRouter } from "next/navigation";

/**
 * Goes back in history when the visitor came from inside MYRYRA;
 * otherwise (new tab, direct link) falls back to a safe internal page.
 */
export default function BackButton({ fallback = "/", label = "Voltar", className = "" }: { fallback?: string; label?: string; className?: string }) {
  const router = useRouter();
  function goBack() {
    let sameOrigin = false;
    try {
      sameOrigin = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
    } catch {
      sameOrigin = false;
    }
    if (sameOrigin && window.history.length > 1) router.back();
    else router.push(fallback);
  }
  return (
    <button type="button" onClick={goBack} className={`inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-violet-400/60 hover:bg-violet-500/10 hover:text-white ${className}`}>
      <span aria-hidden="true">←</span>{label}
    </button>
  );
}
