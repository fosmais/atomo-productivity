"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Platform = "android" | "ios" | null;

const SESSION_KEY = "myryra:install-banner-hidden";
const HIDDEN_PATHS = [/^\/c\//, /^\/certificado/, /^\/p\//, /^\/auth\//];

/** True when the MYRYRA is already running as an installed app (PWA, iOS home screen or the Android app). */
export function runningAsApp(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)").matches || window.matchMedia?.("(display-mode: fullscreen)").matches
    || nav.standalone === true || document.referrer.startsWith("android-app://") || /(?:^|;\s*)myryra_app=android/.test(document.cookie);
}

export function phonePlatform(ua: string): Platform {
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return null;
}

/**
 * Suggests installing the MYRYRA on every visit from a phone browser until it is installed.
 * "Agora não" hides it only for this session, so the suggestion comes back on the next visit.
 */
export default function InstallAppBanner() {
  const tx = useT();
  const [platform, setPlatform] = useState<Platform>(null);
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const p = phonePlatform(navigator.userAgent);
    let hidden = false;
    try { hidden = sessionStorage.getItem(SESSION_KEY) === "1"; } catch { /* private mode */ }
    if (!p || hidden || runningAsApp() || HIDDEN_PATHS.some(r => r.test(window.location.pathname))) return;
    // The home page already links to Google Play: two different "install" options would confuse people.
    if (p === "android" && window.location.pathname === "/") return;
    queueMicrotask(() => setPlatform(p));
    // Installed but opened in the browser tab: Chrome can tell us, so the suggestion does not nag.
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    nav.getInstalledRelatedApps?.().then(apps => { if (apps.length) setPlatform(null); }).catch(() => undefined);
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallEvent); };
    const onInstalled = () => setPlatform(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (!platform) return null;

  const close = () => { try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* ignore */ } setPlatform(null); };
  const install = async () => {
    if (!prompt) { setHelp(h => !h); return; }
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setPlatform(null); else setHelp(false);
  };

  return (
    <aside data-install-banner aria-label={tx("Instalar o app MYRYRA")} className="sticky top-0 z-40 border-b border-violet-400/30 bg-[#160f2e]/95 px-3 py-2 text-white backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app-icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl" />
        <p className="min-w-0 flex-1 text-sm leading-tight">
          <strong className="block">{tx("Tenha a MYRYRA no seu celular")}</strong>
          <span className="text-xs text-slate-300">{tx("Abre mais rápido, com avisos da MIKA e a sua agenda a um toque.")}</span>
        </p>
        <button type="button" onClick={() => void install()} className="min-h-10 shrink-0 rounded-xl bg-violet-500 px-4 text-sm font-semibold hover:bg-violet-400">{tx("Instalar")}</button>
        <button type="button" onClick={close} aria-label={tx("Agora não")} className="min-h-10 min-w-10 shrink-0 rounded-xl text-lg text-slate-300 hover:bg-white/10">✕</button>
      </div>
      {help && (
        <p role="status" className="mx-auto mt-2 max-w-6xl rounded-xl bg-white/[0.06] p-3 text-xs text-slate-200">
          {platform === "ios"
            ? tx("No Safari, toque em Compartilhar (o quadrado com a seta) e depois em \"Adicionar à Tela de Início\".")
            : tx("No Chrome, toque no menu ⋮ (canto de cima) e depois em \"Instalar app\" ou \"Adicionar à tela inicial\".")}
        </p>
      )}
    </aside>
  );
}
