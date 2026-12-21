"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { T, useT } from "@/components/i18n";

// "Primeiro passo juntos" — what the invited person sees. No account: accept, leave a message,
// agree on a moment (and add it to their own calendar). Only what the owner chose to share shows.
type Reply = { kind: "accept" | "message" | "meet"; name: string | null; body: string | null; meetAt: string | null; at: string };
type View = { from: string; supporter: string; step: string; goal: string | null; dueOn: string | null; status: "open" | "done"; accepted: boolean; celebration: string | null; replies: Reply[] };

const field = "w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-slate-400 focus:border-fuchsia-300 focus:outline-none";
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function icsFor(v: View, at: Date) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const end = new Date(at.getTime() + 30 * 60_000);
  const text = (s: string) => s.replace(/[\\,;]/g, m => "\\" + m).replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYRYRA//Primeiro passo juntos//PT", "BEGIN:VEVENT",
    `UID:${stamp(at)}-${Math.random().toString(36).slice(2)}@myryra.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`Perguntar para ${v.from} como foi o primeiro passo`)}`, `DESCRIPTION:${text(`Passo: ${v.step}`)}`,
    "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export default function JuntoClient({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const t = useT();
  const [view, setView] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "ready">("loading");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [meet, setMeet] = useState("");
  const [meetSent, setMeetSent] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function load() {
    const r = await fetch(`/api/junto/${encodeURIComponent(token)}`, { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) as View | null : null;
    if (!d) { setState("missing"); return; }
    setView(d); setState("ready"); setName(n => n || d.supporter);
  }
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) void load(); }); return () => { alive = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function send(kind: "accept" | "message" | "meet") {
    setBusy(true); setNote(null);
    try {
      const at = kind === "meet" ? new Date(meet) : null;
      const r = await fetch(`/api/junto/${encodeURIComponent(token)}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, name, body: kind === "message" ? text : undefined, meetAt: at ? at.toISOString() : undefined }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? "Não foi possível enviar agora.");
      if (kind === "message") { setText(""); setNote(t("Mensagem enviada. 💜")); }
      if (kind === "meet" && at) { setMeetSent(at); setNote(t("Combinado! Adicione ao seu calendário para não esquecer.")); }
      if (kind === "accept") setNote(t("Obrigado por topar! {name} vai saber agora.", { name: view?.from ?? "" }));
      await load();
    } catch (e) { setNote(e instanceof Error ? t(e.message) : t("Não foi possível enviar agora.")); } finally { setBusy(false); }
  }

  const box = "mx-auto max-w-lg rounded-3xl border border-fuchsia-300/30 bg-gradient-to-b from-fuchsia-950/50 to-violet-950/40 p-6";
  return (
    <main className="min-h-screen bg-[#0C0816] px-4 py-10 text-white">
      <p className="mb-6 text-center text-lg font-extrabold tracking-[0.3em]">MYRYRA</p>
      {state === "loading" && <p className="text-center text-sm text-violet-200"><T>{"Abrindo..."}</T></p>}
      {state === "missing" && (
        <div className={box + " text-center"}>
          <h1 className="text-2xl font-bold"><T>{"Este link não está mais disponível"}</T></h1>
          <p className="mt-3 text-sm text-violet-100/85"><T>{"Ele pode ter vencido ou sido cancelado por quem enviou."}</T></p>
        </div>
      )}
      {state === "ready" && view && view.status === "done" && (
        <div className={box + " text-center"}>
          <p className="text-5xl" aria-hidden="true">🎉</p>
          <h1 className="mt-3 text-2xl font-black">“<T>{view.celebration ?? "Eu comecei. E você fez parte disso."}</T>”</h1>
          <p className="mt-2 text-sm text-violet-100">{t("{name} concluiu o primeiro passo: {step}.", { name: view.from, step: view.step })}</p>
          <p className="mt-4 text-sm text-fuchsia-100">{t("Obrigado por estar ao lado, {name}. 💜", { name: view.supporter })}</p>
          <Link href="/login?mode=signup" className="mt-6 inline-block rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold"><T>{"Tem algo que você vive adiando? Comece com a MYRYRA"}</T></Link>
        </div>
      )}
      {state === "ready" && view && view.status === "open" && (
        <div className={box}>
          <p className="text-center text-4xl" aria-hidden="true">💜</p>
          <h1 className="mt-2 text-center text-2xl font-bold">{t("{name} quer você ao lado no primeiro passo", { name: view.from })}</h1>
          {view.goal && <p className="mt-3 text-center text-base text-fuchsia-100">“{view.goal}”</p>}
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.05] p-4">
            <p className="text-xs uppercase tracking-widest text-violet-200"><T>{"O primeiro passo"}</T></p>
            <p className="mt-1 text-lg font-bold">{view.step}</p>
            {view.dueOn && <p className="mt-1 text-sm text-slate-300">{t("até {date}", { date: ddmm(view.dueOn) })}</p>}
          </div>

          <label className="mt-5 block text-xs text-slate-300"><T>{"Seu nome"}</T><input value={name} maxLength={40} onChange={e => setName(e.target.value)} className={field + " mt-1 min-h-11"} /></label>
          {!view.accepted
            ? <button type="button" disabled={busy || !name.trim()} onClick={() => void send("accept")} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-violet-500 font-bold disabled:opacity-50">💜 <T>{"Topo acompanhar"}</T></button>
            : <p className="mt-3 rounded-xl border border-emerald-300/30 bg-emerald-500/10 p-3 text-center text-sm text-emerald-100">✅ <T>{"Você topou acompanhar."}</T></p>}

          <div className="mt-5">
            <label className="block text-xs text-slate-300"><T>{"Deixar uma mensagem"}</T>
              <textarea value={text} maxLength={280} rows={3} onChange={e => setText(e.target.value)} placeholder={t("Ex.: Você consegue! Domingo eu te ligo.")} className={field + " mt-1 py-2"} /></label>
            <button type="button" disabled={busy || !text.trim() || !name.trim()} onClick={() => void send("message")} className="mt-2 min-h-11 w-full rounded-xl border border-fuchsia-300/40 text-sm font-semibold text-fuchsia-100 disabled:opacity-50"><T>{"Enviar mensagem"}</T></button>
          </div>

          <div className="mt-5">
            <label className="block text-xs text-slate-300"><T>{"Combinar um momento para ajudar"}</T><input type="datetime-local" value={meet} onChange={e => setMeet(e.target.value)} className={field + " mt-1 min-h-11"} /></label>
            <button type="button" disabled={busy || !meet || !name.trim()} onClick={() => void send("meet")} className="mt-2 min-h-11 w-full rounded-xl border border-sky-300/40 text-sm font-semibold text-sky-100 disabled:opacity-50"><T>{"Combinar"}</T></button>
            {meetSent && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor(view, meetSent))}`} download="primeiro-passo.ics" className="grid min-h-10 place-items-center rounded-xl bg-sky-500/20 text-xs font-semibold text-sky-100"><T>{"Adicionar ao calendário"}</T></a>
                <a href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Perguntar para ${view.from} como foi o primeiro passo`)}&dates=${meetSent.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}/${new Date(meetSent.getTime() + 1_800_000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}&details=${encodeURIComponent(`Passo: ${view.step}`)}`} target="_blank" rel="noopener noreferrer" className="grid min-h-10 place-items-center rounded-xl bg-sky-500/20 text-xs font-semibold text-sky-100">Google Agenda</a>
              </div>
            )}
          </div>
          {note && <p role="status" className="mt-4 rounded-xl bg-white/[0.06] p-3 text-center text-sm">{note}</p>}
          <p className="mt-6 text-center text-[11px] leading-5 text-slate-400"><T>{"Você não precisa de conta. Seu nome e o que escrever aqui vão só para quem te convidou. Sem links nas mensagens, por segurança."}</T></p>
        </div>
      )}
    </main>
  );
}
