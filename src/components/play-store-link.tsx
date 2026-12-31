"use client";

import { useSyncExternalStore } from "react";
import { isAndroidAppClient, isNativeAndroidShell } from "@/lib/android-app";

export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.myryra.app";
const never = () => () => undefined;

/** "Available on Google Play" for the public home page. Hidden inside the Android app, where it makes no sense. */
export default function PlayStoreLink() {
  const inApp = useSyncExternalStore(never, () => isAndroidAppClient() || isNativeAndroidShell(), () => false);
  if (inApp) return null;
  return (
    <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-14 items-center gap-3 rounded-xl border border-white/30 bg-black px-5 py-2 text-left hover:border-white/60">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 shrink-0 fill-none stroke-emerald-300" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M12 7v7m-3-3 3 3 3-3M10.5 18h3" /></svg>
      <span className="leading-tight"><span className="block text-xs text-violet-100/80">App para Android</span><span className="block font-semibold text-white">Disponível na Google Play</span></span>
    </a>
  );
}
