"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import QrCode from "@/components/qr-code";

type Status = { available: boolean; linked: boolean; bot: string | null };
const HIDE_KEY = "myryra:telegram-cta-hidden";

/**
 * "Faça seus comandos da MIKA pelo Telegram": shown on Você while the person hasn't connected yet.
 * One tap opens the bot already carrying a one-time code; on a computer, a QR code does the same from the phone.
 */
export default function TelegramCta() {
  const t = useT();
  const [status, setStatus] = useState<Status | null>(null);
  const [hidden, setHidden] = useState(true);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/telegram/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => {
      if (!alive || !j) return;
      setStatus(j);
      let dismissed = false;
      try { dismissed = Number(localStorage.getItem(HIDE_KEY) ?? 0) > Date.now(); } catch { /* storage unavailable */ }
      setHidden(dismissed);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  if (!status?.available || status.linked || hidden) return null;

  async function connect(open: boolean) {
    setBusy(true); setError("");
    const res = await fetch("/api/telegram/link", { method: "POST" }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (res?.ok && json?.url) { setLink(json.url); if (open) window.open(json.url, "_blank", "noopener,noreferrer"); }
    else setError(json?.error ? t(json.error) : t("Não foi possível gerar o código agora."));
    setBusy(false);
  }
  function later() {
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + 14 * 86_400_000)); } catch { /* storage unavailable */ }
    setHidden(true);
  }

  return (
    <section aria-labelledby="tg-cta-title" className="mt-4 overflow-hidden rounded-2xl border border-sky-300/30 bg-sky-500/[0.08] p-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">✈️ {t("Novo")}</p>
          <h2 id="tg-cta-title" className="mt-1 text-base font-bold">{t("Faça seus comandos da MIKA pelo Telegram")}</h2>
          <p className="mt-1 text-sm text-slate-300">{t("Sem abrir o app: anote, veja seu dia e mande áudios. Tudo cai na sua conta.")}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label={t("Exemplos")}>
            {["hoje", "anotar pagar a luz amanhã", "🎙️ áudio: dentista quinta às 15h"].map(x => (
              <li key={x} className="rounded-full border border-sky-300/30 px-2.5 py-1 text-sky-100">{t(x)}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!link && <button type="button" disabled={busy} onClick={() => void connect(true)} className="min-h-11 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-sky-950 hover:bg-sky-400 disabled:opacity-50">
              {busy ? t("Gerando...") : t("Conectar em 1 toque")}
            </button>}
            {!link && <button type="button" disabled={busy} onClick={() => void connect(false)} className="hidden min-h-11 rounded-xl border border-white/15 px-3 text-sm lg:inline-block">{t("Mostrar QR code")}</button>}
            <button type="button" onClick={later} className="min-h-11 px-2 text-xs text-slate-400 underline">{t("Agora não")}</button>
          </div>
          {/* Phones block window.open after a network wait, so the real link is always shown as a button to tap. */}
          {link && (
            <div className="mt-3 rounded-xl border border-sky-300/30 bg-sky-500/10 p-3">
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-xl bg-sky-500 px-4 text-sm font-semibold text-sky-950 hover:bg-sky-400">✈️ {t("Abrir a MIKA no Telegram")}</a>
              <p className="mt-2 text-xs text-slate-300">{t("No Telegram, toque em Iniciar (Start) para conectar. O link vale 15 minutos.")}</p>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
        </div>
        {link && (
          <div className="hidden shrink-0 text-center lg:block">
            <QrCode value={link} label={t("QR code para abrir a MIKA no Telegram")} />
            <p className="mt-1 text-[11px] text-slate-400">{t("Escaneie com o celular")}</p>
          </div>
        )}
      </div>
    </section>
  );
}
