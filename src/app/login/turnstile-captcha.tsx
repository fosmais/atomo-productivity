"use client";
import { useEffect, useRef, useState } from "react";
declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Record<string, unknown>) => string;
      remove: (widgetId: string) => void;
    };
  }
}
export default function TurnstileCaptcha({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onToken);
  useEffect(() => { callbackRef.current = onToken; }, [onToken]);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 12000); return () => window.clearTimeout(t); }, []);
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const diagnosticKey = key ? `${key.slice(0, 10)}…${key.slice(-6)} (${key.length} caracteres)` : "ausente";
  useEffect(() => {
    if (!key || !ref.current) return;
    let cancelled = false;
    let widgetId: string | undefined;
    const render = () => {
      if (cancelled || !ref.current || !window.turnstile || widgetId !== undefined) return;
      widgetId = window.turnstile.render(ref.current, {
        sitekey: key,
        theme: "dark",
        callback: (token: string) => { setErrorCode(null); callbackRef.current(token); },
        "expired-callback": () => callbackRef.current(""),
        "error-callback": (code: string) => { setErrorCode(code || "unknown"); callbackRef.current(""); },
      });
      setShown(true);
    };
    let script = document.getElementById("myryra-turnstile") as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = "myryra-turnstile";
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", render);
    const poll = window.setInterval(render, 250);
    render();
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      script?.removeEventListener("load", render);
      if (widgetId !== undefined) window.turnstile?.remove(widgetId);
      callbackRef.current("");
    };
  }, [key]);
  return <div>{!shown && <p className="flex min-h-16 items-center justify-center gap-2 rounded-xl border border-dashed border-violet-400/30 text-xs text-violet-200" role="status"><span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-violet-300 border-t-transparent" />{slow ? "A verificação está demorando. Confira sua internet ou recarregue a página." : "Carregando verificação de segurança..."}</p>}<div ref={ref} aria-label="Verificação antirobô" className={shown ? "min-h-16" : "h-0 overflow-hidden"} />{errorCode && <p className="mt-2 text-xs text-amber-200">Diagnóstico Turnstile: Site Key {diagnosticKey}. Confirme o identificador no painel Cloudflare.</p>}{errorCode && <p role="alert" className="mt-2 text-xs text-rose-300">Falha na verificação de segurança (código {errorCode}). Atualize a página ou verifique se o domínio está autorizado no Cloudflare.</p>}</div>;
}
