"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import QrCode from "@/components/qr-code";

type Status = { available: boolean; linked: boolean; bot: string | null };

/** Connect MIKA on Telegram: one tap opens the bot with a one-time code; tapping Start links the chat. */
export default function TelegramConnect() {
  const t = useT();
  const [status, setStatus] = useState<Status | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    fetch("/api/telegram/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) setStatus(j); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!status?.available) return null;

  async function start() {
    setBusy(true); setError("");
    const res = await fetch("/api/telegram/link", { method: "POST" }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (res?.ok && json?.url) { setLink(json.url); window.open(json.url, "_blank", "noopener,noreferrer"); }
    else setError(json?.error ? t(json.error) : t("Não foi possível gerar o código agora."));
    setBusy(false);
  }
  async function disconnect() {
    setBusy(true);
    await fetch("/api/telegram/link", { method: "DELETE" }).catch(() => null);
    setStatus({ ...status!, linked: false }); setLink(null); setBusy(false);
  }

  return (
    <section id="telegram" aria-labelledby="tg-title" className="scroll-mt-24 rounded-2xl border border-sky-300/30 bg-sky-500/[0.07] p-4">
      <h2 id="tg-title" className="font-semibold">✈️ {t("MIKA no Telegram")}</h2>
      {status.linked ? (
        <>
          <p className="mt-1 text-sm text-slate-200">{t("Conectado. No Telegram, escreva hoje, anotar ... ou mande um áudio.")}</p>
          <p className="mt-1 text-xs text-slate-400">{t("🔔 A MIKA te manda a agenda às 7h e avisa antes dos compromissos. Para pausar, escreva parar lembretes.")}</p>
          <button type="button" disabled={busy} onClick={() => void disconnect()} className="mt-3 min-h-10 rounded-xl border border-white/15 px-3 text-xs font-semibold hover:bg-white/10 disabled:opacity-50">{t("Desconectar")}</button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-200">{t("Anote tarefas, veja seu dia e mande áudios para a MIKA pelo Telegram, sem abrir o app.")}</p>
          {link ? (
            <div className="mt-3 flex items-start gap-4">
              <p className="flex-1 text-sm">{t("No Telegram, toque em Iniciar (Start) para conectar. O link vale 15 minutos.")} <a href={link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-sky-500 px-4 font-semibold text-sky-950">✈️ {t("Abrir a MIKA no Telegram")}</a></p>
              <div className="hidden shrink-0 text-center lg:block"><QrCode value={link} label={t("QR code para abrir a MIKA no Telegram")} size={132} /><p className="mt-1 text-[11px] text-slate-400">{t("Escaneie com o celular")}</p></div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => void start()} className="mt-3 min-h-11 rounded-xl bg-sky-500 px-4 text-sm font-semibold text-sky-950 hover:bg-sky-400 disabled:opacity-50">{busy ? t("Gerando...") : t("Conectar Telegram")}</button>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
        </>
      )}
    </section>
  );
}
