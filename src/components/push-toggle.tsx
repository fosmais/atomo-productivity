"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n";
import { askNativePush, hasNativePush, isNativeAndroidShell } from "@/lib/android-app";
import { deviceState, disableDevice, enableDevice, sendTest, type DeviceState } from "@/lib/push/client";

/** "Avisos no celular": subscribes this device to MIKA notices (works with the app closed). */
export default function PushToggle({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const [state, setState] = useState<DeviceState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    let alive = true;
    deviceState().then(s => { if (alive) setState(s); }).catch(() => { if (alive) setState("off"); });
    return () => { alive = false; };
  }, []);

  async function enable() {
    setBusy(true); setNote("");
    const r = await enableDevice();
    setState(r.state);
    // A real test right away: the person sees it arrive, or learns now that it does not.
    setNote(r.state === "on" ? await sendTest() : r.error ?? "");
    setBusy(false);
  }
  async function disable() {
    setBusy(true); setNote("");
    try { await disableDevice(); setState("off"); } catch { setNote("Não foi possível desativar agora."); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setNote("");
    setNote(await sendTest()); setBusy(false);
  }

  if (state === "loading" || state === "unconfigured") return null;
  const btn = "min-h-10 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50";
  return (
    <div className={compact ? "" : "mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3"}>
      {state === "off" && <button type="button" disabled={busy} onClick={() => void enable()} className={`${btn} border-sky-300/50 text-sky-100 hover:bg-sky-400/10`}>{busy ? t("Ativando...") : t("🔔 Ativar avisos no celular")}</button>}
      {state === "on" && <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-emerald-200">{t("🔔 Avisos ativos neste aparelho, mesmo com o app fechado.")}</span><button type="button" disabled={busy} onClick={() => void test()} className={`${btn} border-white/20 text-slate-100`}>{t("Enviar teste")}</button><button type="button" disabled={busy} onClick={() => void disable()} className="min-h-10 text-xs text-slate-400 underline">{t("Desativar")}</button></div>}
      {state === "denied" && hasNativePush() && <div className="text-xs text-amber-200"><p>{t("As notificações do MYRYRA estão desligadas neste celular.")}</p><button type="button" onClick={() => void askNativePush("settings")} className={`${btn} mt-2 border-amber-200/50 text-amber-100`}>{t("Abrir ajustes do celular")}</button></div>}
      {state === "denied" && !hasNativePush() && <p className="text-xs text-amber-200">{t("Os avisos estão bloqueados neste navegador. Libere em Configurações do site → Notificações e recarregue.")}</p>}
      {state === "ios-install" && <p className="text-xs text-slate-300">{t("No iPhone: toque em Compartilhar → Adicionar à Tela de Início, abra a MYRYRA por lá e ative os avisos.")}</p>}
      {state === "unsupported" && <p className="text-xs text-slate-400">{t(isNativeAndroidShell() ? "No app Android, os avisos com o app fechado chegam pelo Telegram da MIKA por enquanto." : "Este navegador não recebe avisos com o app fechado. No celular, use o Chrome (Android) ou adicione à Tela de Início (iPhone).")}</p>}
      {note && <p role="status" className="mt-2 text-xs text-slate-300">{t(note)}</p>}
    </div>
  );
}
