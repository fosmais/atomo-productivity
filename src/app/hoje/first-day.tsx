"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { T, useLocale, useT } from "@/components/i18n";
import TelegramConnect from "@/components/telegram-connect";
import { browserState, deviceState, enableDevice, type DeviceState } from "@/lib/push/client";
import { localInput, quickTimes, type QuickTime } from "@/lib/steps/times";

const IDEAS = ["Pagar uma conta", "Ligar para alguém", "Caminhar 20 minutos", "Estudar um pouco"];
const card = (on: boolean) => `rounded-2xl border-2 text-left ${on ? "border-violet-400 bg-violet-500/25" : "border-white/20 bg-white/[0.05] hover:border-violet-400/60"}`;
const primary = "flex min-h-14 w-full items-center justify-center rounded-2xl bg-violet-600 px-4 text-[17px] font-semibold text-white hover:bg-violet-500 disabled:opacity-60";
const link = "inline-flex min-h-11 items-center text-base font-medium text-violet-200 underline";

type Saved = { title: string; at: Date; email: boolean; push: boolean; telegram: "linked" | "connect" | null; pushFailed: boolean };

/** The first 60 seconds: one small thing, with day and time, and where to be reminded. Dream and group stay one tap away. */
export default function FirstDay({ firstName, again }: { firstName: string; again: boolean }) {
  const t = useT(), locale = useLocale();
  const [screen, setScreen] = useState<"what" | "when" | "done">("what");
  const [title, setTitle] = useState("");
  const [times, setTimes] = useState<QuickTime[]>([]);
  const [pick, setPick] = useState<QuickTime["id"] | "other">("morning");
  const [other, setOther] = useState("");
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [tg, setTg] = useState<{ available: boolean; linked: boolean } | null>(null);
  const [want, setWant] = useState({ email: true, push: true, telegram: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const top = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let alive = true;
    queueMicrotask(() => { if (alive) { setTimes(quickTimes()); setDevice(browserState()); } });
    void deviceState().then(s => { if (alive) setDevice(s); }).catch(() => undefined);
    void fetch("/api/telegram/link", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (alive && j) { setTg({ available: Boolean(j.available), linked: Boolean(j.linked) }); if (j.linked) setWant(w => ({ ...w, telegram: true })); } }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const go = (s: "what" | "when" | "done") => { setError(""); setScreen(s); if (s === "when") setTimes(quickTimes()); requestAnimationFrame(() => { window.scrollTo(0, 0); top.current?.focus(); }); };
  const canPush = device === "off" || device === "on";
  const clean = title.replace(/\s+/g, " ").trim();
  const hm = (d: Date) => d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });

  async function save() {
    const at = pick === "other" ? new Date(other) : times.find(x => x.id === pick)?.at;
    if (!at || Number.isNaN(at.getTime()) || at.getTime() < Date.now()) { setError(t("Escolha um horário que ainda não passou.")); return; }
    setBusy(true); setError("");
    // Asked inside the tap, as browsers require, but saving never waits for the answer.
    const asking = canPush && want.push ? (device === "on" ? Promise.resolve({ state: "on" as DeviceState }) : enableDevice()) : null;
    const res = await fetch("/api/steps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: clean, at: at.toISOString(), email: want.email }) }).catch(() => null);
    const j = await res?.json().catch(() => null) as { error?: string } | null;
    if (!res?.ok) { setBusy(false); setError(t(j?.error ?? "Não foi possível salvar agora.")); return; }
    const answer = asking && await Promise.race([asking, new Promise<null>(r => setTimeout(() => r(null), 15_000))]);
    const push = answer?.state === "on";
    if (answer) setDevice(answer.state);
    setBusy(false);
    setSaved({ title: clean, at, email: want.email, push, telegram: want.telegram && tg?.available ? (tg.linked ? "linked" : "connect") : null, pushFailed: canPush && want.push && !push });
    go("done");
  }

  const where = saved ? [saved.email && t("por e-mail"), saved.push && t("neste celular"), saved.telegram === "linked" && t("no Telegram")].filter(Boolean) as string[] : [];
  const join = (a: string[]) => a.length < 2 ? a[0] : `${a.slice(0, -1).join(", ")} ${t("e")} ${a[a.length - 1]}`;

  return (
    <div data-first-day className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-md flex-col gap-6 pt-2">
      {screen === "what" && <>
        <div className="flex items-center gap-3">
          <img src="/mika-288.webp" alt="MIKA" width={64} height={64} className="h-16 w-16 shrink-0 object-contain" />
          <p className="text-base leading-snug text-slate-300">{again ? <T>{"Vamos tirar mais uma coisa da sua cabeça."}</T> : <>{t("Oi")}{firstName ? `, ${firstName}` : ""}! <T>{"Eu sou a MIKA. Vamos tirar uma coisa da sua cabeça."}</T></>}</p>
        </div>
        <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-[1.15] tracking-tight outline-none"><T>{"O que você não pode esquecer esta semana?"}</T></h1>
        <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); if (clean.length < 2) { setError(t("Escreva o que você quer lembrar (de 2 a 120 letras).")); return; } go("when"); }}>
          <label htmlFor="step-title" className="text-sm text-slate-300"><T>{"Escreva do seu jeito"}</T></label>
          <input id="step-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} autoComplete="off" enterKeyHint="next" placeholder={t("Ex.: marcar o dentista")}
            className="h-[60px] w-full rounded-2xl border-2 border-violet-400 bg-[#140f2e] px-4 text-lg font-medium text-white placeholder:text-slate-400" />
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button type="submit" className={primary}><T>{"Continuar"}</T></button>
        </form>
        <div className="flex flex-col gap-2.5">
          <p className="text-sm text-slate-300"><T>{"Sem ideia? Toque em uma"}</T></p>
          <div className="flex flex-wrap gap-2">{IDEAS.map(i => <button key={i} type="button" onClick={() => { setTitle(t(i)); go("when"); }} className="min-h-11 rounded-full border border-slate-500 bg-white/[0.05] px-4 text-[15px] font-medium hover:border-violet-400">{t(i)}</button>)}</div>
        </div>
        <div className="mt-auto flex flex-col items-start border-t border-white/15 pt-4">
          <p className="text-sm text-slate-300"><T>{"Veio por outro motivo?"}</T></p>
          <Link href="/combinado" className={link}><T>{"Combinar uma data com um grupo"}</T></Link>
          <Link href="/journey#journey-create" className={link}><T>{"Planejar um sonho maior"}</T></Link>
          <Link href="/hoje?dia=1" className={link}><T>{"Só conhecer o app"}</T></Link>
        </div>
      </>}

      {screen === "when" && <>
        <button type="button" onClick={() => go("what")} className="inline-flex min-h-11 items-center self-start text-base font-medium text-violet-200"><T>{"Voltar"}</T></button>
        <div>
          <p className="break-words text-base font-semibold text-violet-200">{clean}</p>
          <h1 ref={top} tabIndex={-1} className="mt-1 text-[28px] font-bold leading-tight tracking-tight outline-none"><T>{"Quando você vai fazer?"}</T></h1>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {times.map(x => <button key={x.id} type="button" aria-pressed={pick === x.id} onClick={() => setPick(x.id)} className={`${card(pick === x.id)} min-h-16 px-3.5 py-2`}><span className="block font-semibold">{t(x.label)}</span><span className="block text-sm text-slate-300">{hm(x.at)}</span></button>)}
          <button type="button" aria-pressed={pick === "other"} onClick={() => { setPick("other"); if (!other) setOther(localInput(new Date(Date.now() + 2 * 86_400_000))); }} className={`${card(pick === "other")} min-h-16 px-3.5 py-2`}><span className="block font-semibold"><T>{"Outro dia"}</T></span><span className="block text-sm text-slate-300"><T>{"Escolher"}</T></span></button>
          {pick === "other" && <label className="col-span-2 text-sm text-slate-300"><T>{"Dia e hora"}</T><input type="datetime-local" value={other} onChange={e => setOther(e.target.value)} className="mt-1 h-14 w-full rounded-2xl border-2 border-violet-400 bg-[#140f2e] px-4 text-base text-white [color-scheme:dark]" /></label>}
        </div>
        <fieldset className="flex min-w-0 flex-col gap-2.5">
          <legend className="mb-2.5 text-xl font-semibold"><T>{"Onde a MIKA te lembra?"}</T></legend>
          <Channel on={want.email} set={v => setWant({ ...want, email: v })} name={t("E-mail")} text={t("Funciona em qualquer celular")} />
          {canPush && <Channel on={want.push} set={v => setWant({ ...want, push: v })} name={t("Aviso neste celular")} text={t("Chega com o app fechado")} />}
          {tg?.available && <Channel on={want.telegram} set={v => setWant({ ...want, telegram: v })} name="Telegram" text={t(tg.linked ? "Já conectado" : "Conecta em um toque depois de salvar")} />}
        </fieldset>
        <div className="mt-auto flex flex-col gap-2.5">
          {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
          <button type="button" disabled={busy} onClick={() => void save()} className={primary}>{t(busy ? "Salvando..." : want.email || (canPush && want.push) || want.telegram ? "Marcar e me lembrar" : "Marcar sem aviso")}</button>
          <p className="text-center text-sm text-slate-300"><T>{"Só sobre o que você marcar. Dá para desligar quando quiser."}</T></p>
        </div>
      </>}

      {screen === "done" && saved && <>
        <div className="flex flex-col items-center gap-4 text-center">
          <img src="/mika-288.webp" alt="" width={144} height={144} className="h-36 w-36 object-contain" />
          <h1 ref={top} tabIndex={-1} className="text-[32px] font-bold leading-[1.15] tracking-tight outline-none"><T>{where.length ? "Pronto. Pode esquecer, eu lembro." : "Pronto. Está na sua agenda."}</T></h1>
        </div>
        <div className="flex flex-col gap-1.5 rounded-[20px] bg-violet-500/25 p-5">
          <p className="text-[15px] font-semibold text-violet-200">{saved.at.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}, {hm(saved.at)}</p>
          <p className="break-words text-[22px] font-bold leading-tight">{saved.title}</p>
          {where.length > 0 && <p className="mt-1 text-[15px] text-slate-200">{t("Vou te avisar {where}.", { where: join(where) })}</p>}
          {saved.pushFailed && <p className="text-sm text-amber-100"><T>{"O aviso neste celular não foi liberado."}</T></p>}
        </div>
        {saved.telegram === "connect" && <TelegramConnect />}
        <div className="flex flex-col gap-2.5">
          <h2 className="text-lg font-semibold"><T>{"Mais alguma coisa na cabeça?"}</T></h2>
          <button type="button" onClick={() => { setTitle(""); setPick("morning"); go("what"); }} className={primary}><T>{"Anotar outra"}</T></button>
          <a href="/hoje?dia=1" className="flex min-h-14 items-center justify-center rounded-2xl border border-slate-400 text-[17px] font-semibold hover:bg-white/10"><T>{"Ir para o meu dia"}</T></a>
        </div>
        <p className="mt-auto border-t border-white/15 pt-4 text-[15px] leading-relaxed text-slate-300"><T>{"Quer companhia?"}</T> <Link href="/combinado" className="font-medium text-violet-200 underline"><T>{"Combine uma data com um grupo"}</T></Link> <T>{"pelo WhatsApp. Ninguém precisa criar conta."}</T></p>
      </>}
    </div>
  );
}

function Channel({ on, set, name, text }: { on: boolean; set: (v: boolean) => void; name: string; text: string }) {
  return (
    <label className={`${card(on)} flex min-h-[68px] cursor-pointer items-center gap-3 px-3.5 py-2`}>
      <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} className="h-6 w-6 shrink-0 accent-violet-600" />
      <span><span className="block font-semibold">{name}</span><span className="block text-sm text-slate-300">{text}</span></span>
    </label>
  );
}
