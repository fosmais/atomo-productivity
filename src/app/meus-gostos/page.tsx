"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import UniverseNav from "@/components/universe-nav";

type Favorite = { name: string; kind: "restaurante" | "hotel" | "outro"; address?: string };
type Tastes = { likes?: string[]; avoid?: string[]; transport?: string; budget?: string; homeAddress?: string; workAddress?: string; favorites?: Favorite[]; city?: string; travelMinutes?: number };

const TRANSPORTS: [string, string][] = [["uber", "🚗 Uber"], ["99", "🚕 99"], ["transporte_publico", "🚇 Transporte público"], ["carro", "🚙 Carro próprio"], ["a_pe", "🚶 A pé"], ["bicicleta", "🚲 Bicicleta"]];
const BUDGETS: [string, string][] = [["economico", "💰 Econômico"], ["moderado", "💰💰 Moderado"], ["premium", "💰💰💰 Premium"]];
const LIKE_IDEAS = ["Comida japonesa", "Italiana", "Churrasco", "Vegetariana", "Café", "Hambúrguer", "Frutos do mar", "Lugares tranquilos", "Música ao vivo"];
const input = "w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-sm text-white placeholder:text-slate-500";
const splitList = (v: string) => v.split(",").map(x => x.trim()).filter(Boolean);

export default function MyTastesPage() {
  const [t, setT] = useState<Tastes>({});
  const [likesText, setLikesText] = useState("");
  const [avoidText, setAvoidText] = useState("");
  const [fav, setFav] = useState<Favorite>({ name: "", kind: "restaurante", address: "" });
  const [state, setState] = useState<"loading" | "ready" | "auth" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/me/tastes", { cache: "no-store" }).then(async r => {
      if (!alive) return;
      if (r.status === 401 || r.status === 403) { setState("auth"); return; }
      const j = await r.json();
      if (!r.ok) { setState("error"); return; }
      setT(j.tastes ?? {}); setLikesText((j.tastes?.likes ?? []).join(", ")); setAvoidText((j.tastes?.avoid ?? []).join(", ")); setState("ready");
    }).catch(() => { if (alive) setState("error"); });
    return () => { alive = false; };
  }, []);

  async function save(next?: Tastes) {
    if (busy) return;
    const payload: Tastes = { ...(next ?? t), likes: splitList(likesText), avoid: splitList(avoidText) };
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/me/tastes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tastes: payload }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Não foi possível salvar.");
      setT(j.tastes); setJustSaved(true); setMessage("Salvo! 💜");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao salvar."); }
    finally { setBusy(false); }
  }
  async function wipe() {
    if (busy || !window.confirm("Apagar todos os seus gostos e endereços salvos?")) return;
    setBusy(true);
    try {
      const r = await fetch("/api/me/tastes", { method: "DELETE" });
      if (!r.ok) throw new Error("Não foi possível apagar.");
      setT({}); setLikesText(""); setAvoidText(""); setMessage("Tudo apagado.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao apagar."); }
    finally { setBusy(false); }
  }
  function addFavorite() {
    if (!fav.name.trim()) return;
    const favorites = [...(t.favorites ?? []), { name: fav.name.trim(), kind: fav.kind, ...(fav.address?.trim() ? { address: fav.address.trim() } : {}) }].slice(0, 20);
    setT({ ...t, favorites }); setFav({ name: "", kind: "restaurante", address: "" });
  }
  function addLike(idea: string) {
    const list = splitList(likesText);
    if (!list.includes(idea)) setLikesText([...list, idea].join(", "));
  }

  return (
    <main className="min-h-dvh bg-[#08061a] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 text-white lg:pt-0 lg:pb-8">
      <UniverseNav active="resolve" />
      <div className="mx-auto max-w-xl space-y-5">
        <Link href="/resolve" className="text-sm text-violet-300">← Voltar ao Resolve</Link>
        <header className="rounded-2xl border border-violet-400/30 bg-violet-950/40 p-5">
          <p className="text-xs uppercase tracking-widest text-violet-300">MIKA Concierge</p>
          <h1 className="mt-2 text-2xl font-semibold">💜 Meus gostos</h1>
          <p className="mt-2 text-sm text-slate-300">Conte o que você curte. A MIKA usa isso para sugerir transporte, restaurantes, hotéis e programas do seu jeito. Você edita ou apaga quando quiser.</p>
        </header>
        {state === "loading" && <p className="text-sm text-slate-400">Carregando...</p>}
        {state === "auth" && <p className="rounded-xl border border-amber-300/40 bg-amber-400/10 p-4 text-sm">Entre na sua conta para salvar seus gostos. <Link href="/login" className="underline">Entrar</Link></p>}
        {state === "error" && <p role="alert" className="rounded-xl border border-rose-400/40 p-4 text-sm text-rose-200">Não foi possível carregar agora. Tente de novo em instantes.</p>}
        {state === "ready" && <form onSubmit={e => { e.preventDefault(); void save(); }} className="space-y-5">
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold">Do que você gosta?</h2>
            <input value={likesText} onChange={e => setLikesText(e.target.value)} placeholder="Ex.: comida japonesa, café, lugares tranquilos" className={input} aria-label="Do que você gosta (separe por vírgulas)" />
            <div className="flex flex-wrap gap-2">{LIKE_IDEAS.map(i => <button key={i} type="button" onClick={() => addLike(i)} className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200 hover:border-violet-400/60">+ {i}</button>)}</div>
            <label className="block text-sm">O que prefere evitar
              <input value={avoidText} onChange={e => setAvoidText(e.target.value)} placeholder="Ex.: lugares barulhentos, comida apimentada" className={input + " mt-1"} />
            </label>
            <p className="text-[11px] text-slate-400">Não informe aqui dados de saúde (como alergias ou condições médicas).</p>
          </section>
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold">Como você prefere se deslocar?</h2>
            <div className="flex flex-wrap gap-2">{TRANSPORTS.map(([v, l]) => <button key={v} type="button" aria-pressed={t.transport === v} onClick={() => setT({ ...t, transport: t.transport === v ? undefined : v })} className={`min-h-10 rounded-full border px-3 text-sm ${t.transport === v ? "border-violet-400 bg-violet-500/25" : "border-white/15 text-slate-200"}`}>{l}</button>)}</div>
            <h2 className="pt-2 font-semibold">Faixa de orçamento</h2>
            <div className="flex flex-wrap gap-2">{BUDGETS.map(([v, l]) => <button key={v} type="button" aria-pressed={t.budget === v} onClick={() => setT({ ...t, budget: t.budget === v ? undefined : v })} className={`min-h-10 rounded-full border px-3 text-sm ${t.budget === v ? "border-violet-400 bg-violet-500/25" : "border-white/15 text-slate-200"}`}>{l}</button>)}</div>
          </section>
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold">Endereços (opcional)</h2>
            <p className="text-xs text-slate-400">Usados só para montar rotas e o botão do Uber. Não são enviados para a inteligência artificial.</p>
            <input value={t.homeAddress ?? ""} onChange={e => setT({ ...t, homeAddress: e.target.value })} placeholder="Casa" className={input} aria-label="Endereço de casa" />
            <input value={t.workAddress ?? ""} onChange={e => setT({ ...t, workAddress: e.target.value })} placeholder="Trabalho" className={input} aria-label="Endereço do trabalho" />
          </section>
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold">Concierge do dia</h2>
            <p className="text-xs text-slate-400">Com isso a MIKA avisa a hora de sair e o tempo do dia. Só o nome da cidade é usado para a previsão.</p>
            <input value={t.city ?? ""} onChange={e => setT({ ...t, city: e.target.value })} placeholder="Sua cidade (ex.: São Paulo)" className={input} aria-label="Sua cidade" />
            <label className="block text-sm text-slate-300">Quanto tempo você costuma levar até seus compromissos?
              <select value={t.travelMinutes ?? ""} onChange={e => setT({ ...t, travelMinutes: e.target.value ? Number(e.target.value) : undefined })} className={input + " mt-2"} aria-label="Tempo médio de deslocamento">
                <option value="">Deixar a MIKA estimar</option>
                {[10, 15, 20, 30, 40, 50, 60, 75, 90, 120].map(m => <option key={m} value={m}>{m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`}</option>)}
              </select>
            </label>
          </section>
          <section className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-semibold">Lugares favoritos</h2>
            {(t.favorites ?? []).length > 0 && <ul className="space-y-2">{(t.favorites ?? []).map((f, i) => <li key={f.name + i} className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/60 p-3 text-sm"><span className="min-w-0"><span className="block truncate">{f.kind === "restaurante" ? "🍽️" : f.kind === "hotel" ? "🏨" : "⭐"} {f.name}</span>{f.address && <span className="block truncate text-xs text-slate-400">{f.address}</span>}</span><button type="button" onClick={() => setT({ ...t, favorites: (t.favorites ?? []).filter((_, j) => j !== i) })} className="text-xs text-rose-200 underline">Remover</button></li>)}</ul>}
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input value={fav.name} onChange={e => setFav({ ...fav, name: e.target.value })} placeholder="Nome do lugar" className={input} aria-label="Nome do lugar favorito" />
              <select value={fav.kind} onChange={e => setFav({ ...fav, kind: e.target.value as Favorite["kind"] })} className={input} aria-label="Tipo"><option value="restaurante">Restaurante</option><option value="hotel">Hotel</option><option value="outro">Outro</option></select>
            </div>
            <input value={fav.address ?? ""} onChange={e => setFav({ ...fav, address: e.target.value })} placeholder="Endereço ou cidade (opcional)" className={input} aria-label="Endereço do favorito" />
            <button type="button" onClick={addFavorite} disabled={!fav.name.trim()} className="rounded-lg border border-violet-400/50 px-3 py-2 text-sm text-violet-100 disabled:opacity-40">+ Adicionar favorito</button>
          </section>
          <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-violet-600 font-semibold disabled:opacity-50">{busy ? "Salvando..." : "Salvar meus gostos"}</button>
          {message && <p role="status" className="text-center text-sm text-violet-100">{message}</p>}
          {justSaved && (() => {
            const like = t.likes?.[0];
            const ideas = [
              like ? `Onde comer ${like} hoje à noite${t.homeAddress ? " perto de casa" : t.city ? ` em ${t.city}` : ""}` : null,
              t.favorites?.[0] ? `Ir ao ${t.favorites[0].name} amanhã às 20h` : null,
              "Organizar um jantar no sábado com amigos",
            ].filter((x): x is string => Boolean(x)).slice(0, 3);
            return (
              <section aria-label="O que a MIKA faz com seus gostos" className="rounded-2xl border border-violet-400/40 bg-violet-950/40 p-5">
                <h2 className="font-semibold">✦ Veja a MIKA usando seus gostos agora</h2>
                <p className="mt-1 text-sm text-slate-300">Toque em um pedido e a MIKA prepara o plano com restaurantes, Uber, mensagem e agenda do seu jeito.</p>
                <div className="mt-3 flex flex-col gap-2">
                  {ideas.map(i => <Link key={i} href={`/resolve?q=${encodeURIComponent(i)}`} className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm hover:bg-white/10">“{i}” →</Link>)}
                </div>
                <ul className="mt-3 space-y-1 text-xs text-slate-300">
                  {t.favorites?.length ? <li>💜 Seus favoritos já aparecem no <Link href="/resolve" className="underline">Resolve</Link> com Uber e rota em um toque.</li> : null}
                  {t.city ? <li>🌤️ O Concierge do dia em <Link href="/hoje" className="underline">Hoje</Link> mostra o tempo em {t.city} e a hora de sair.</li> : null}
                  {t.transport ? <li>🚗 Rotas e corridas já abrem no seu jeito de ir.</li> : null}
                </ul>
              </section>
            );
          })()}
          <button type="button" onClick={() => void wipe()} className="block w-full text-center text-xs text-rose-200 underline">Apagar tudo</button>
        </form>}
      </div>
    </main>
  );
}
