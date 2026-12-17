"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";

/** Small Telegram shortcut in the top navigation, only when the bot is available to this person. Cached per tab. */
export default function TelegramNavLink() {
  const t = useT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let alive = true;
    const KEY = "myryra:tg-available";
    const apply = (v: boolean) => { if (alive) setShow(v); };
    let cached: string | null = null;
    try { cached = sessionStorage.getItem(KEY); } catch { /* storage unavailable */ }
    if (cached !== null) { queueMicrotask(() => apply(cached === "1")); return () => { alive = false; }; }
    fetch("/api/telegram/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => {
      const v = Boolean(j?.available);
      try { sessionStorage.setItem(KEY, v ? "1" : "0"); } catch { /* storage unavailable */ }
      apply(v);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!show) return null;
  return (
    <a href="/hoje#telegram" title={t("MIKA no Telegram")} aria-label={t("MIKA no Telegram")} className="ml-1 inline-flex min-h-9 items-center gap-1 rounded-full border border-sky-300/30 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/10">
      <span aria-hidden="true">✈️</span><span>{t("Telegram")}</span>
    </a>
  );
}
