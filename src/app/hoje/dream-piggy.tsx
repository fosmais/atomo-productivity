"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Shelf, ShelfCard } from "@/components/shelf";
import { MONEY_DREAMS, DREAMS, monthlySaving, percentSaved } from "@/lib/dreams/catalog";
import { brl, parseCents } from "@/lib/money/parse-cents";

type Goal = { id: string; title: string; target_cents: number; saved_cents: number };

const emojiFor = (title: string) => DREAMS.find(d => d.label.toLowerCase() === title.toLowerCase())?.emoji ?? "🐷";

/**
 * "Cofrinho do sonho" on Você: the person's savings goals (the same ones as
 * Organiza → Finanças) with progress, a quick "Guardei" and a monthly target.
 * Amounts are only what the person types; nothing is moved or invested.
 */
export default function DreamPiggy() {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const client = createClient();
        const { data: auth } = await client.auth.getUser();
        if (!auth.user) return;
        const { data, error: e } = await client.from("myryra_finance_goals").select("id,title,target_cents,saved_cents").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(12);
        if (alive && !e) setGoals((data ?? []).map(g => ({ ...g, target_cents: Number(g.target_cents), saved_cents: Number(g.saved_cents) })) as Goal[]);
      } catch { if (alive) setGoals([]); }
    };
    void load();
    const onUpdate = () => void load();
    window.addEventListener("myryra:finance-updated", onUpdate);
    return () => { alive = false; window.removeEventListener("myryra:finance-updated", onUpdate); };
  }, []);

  async function save(goal: Goal) {
    const add = parseCents(amount);
    if (!add) { setError("Digite quanto você guardou, por exemplo 150 ou 150,50."); return; }
    const next = Math.min(goal.target_cents, goal.saved_cents + add);
    setBusy(true); setError("");
    try {
      const client = createClient();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) throw new Error("Entre novamente para salvar.");
      const { data, error: e } = await client.from("myryra_finance_goals").update({ saved_cents: next }).eq("id", goal.id).eq("user_id", auth.user.id).select("id,saved_cents").single();
      if (e || !data) throw new Error("Não foi possível salvar agora.");
      setGoals(prev => prev?.map(g => g.id === goal.id ? { ...g, saved_cents: Number(data.saved_cents) } : g) ?? prev);
      setAdding(null); setAmount("");
      if (Number(data.saved_cents) >= goal.target_cents) window.dispatchEvent(new CustomEvent("myryra:celebrate", { detail: { reason: "piggy" } }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar agora."); }
    finally { setBusy(false); }
  }

  async function create() {
    const title = newTitle.trim();
    const target = parseCents(newTarget);
    if (!title || title.length > 100 || !target) { setError("Escolha o sonho e quanto ele custa."); return; }
    setBusy(true); setError("");
    try {
      const client = createClient();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) throw new Error("Entre novamente para salvar.");
      const { data, error: e } = await client.from("myryra_finance_goals").insert({ user_id: auth.user.id, title, target_cents: target, priority: "important" }).select("id,title,target_cents,saved_cents").single();
      if (e || !data) throw new Error("Não foi possível criar o cofrinho agora.");
      setGoals(prev => [{ ...data, target_cents: Number(data.target_cents), saved_cents: Number(data.saved_cents) } as Goal, ...(prev ?? [])]);
      setCreating(false); setNewTitle(""); setNewTarget("");
      window.dispatchEvent(new Event("myryra:finance-updated"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível criar o cofrinho agora."); }
    finally { setBusy(false); }
  }

  if (goals === null) return null;

  const form = (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {MONEY_DREAMS.map(d => (
          <button key={d.slug} type="button" onClick={() => setNewTitle(d.label)} className={`rounded-full border px-2.5 py-1 text-xs ${newTitle === d.label ? "border-violet-300 bg-violet-500/25 text-white" : "border-white/15 text-slate-300"}`}>{d.emoji} {d.label}</button>
        ))}
      </div>
      <input value={newTitle} onChange={e => setNewTitle(e.target.value)} maxLength={100} placeholder="Ou escreva o seu sonho" className="h-10 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm" />
      <input value={newTarget} onChange={e => setNewTarget(e.target.value)} inputMode="decimal" placeholder="Quanto custa? Ex.: 40.000" className="h-10 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm" />
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void create()} className="h-10 flex-1 rounded-lg bg-violet-600 text-sm font-semibold disabled:opacity-50">{busy ? "Criando..." : "Criar cofrinho"}</button>
        <button type="button" onClick={() => { setCreating(false); setError(""); }} className="h-10 rounded-lg px-3 text-sm text-slate-300">Cancelar</button>
      </div>
    </div>
  );

  if (goals.length === 0) {
    return (
      <section id="cofrinho" aria-label="Cofrinho do sonho" className="scroll-mt-24 rounded-2xl border border-fuchsia-300/25 bg-fuchsia-500/[0.06] p-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="text-2xl">🐷</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold">Cofrinho do sonho</h2>
            <p className="text-xs text-slate-300">Casa, negócio, carro ou viagem: veja quanto falta e quanto guardar por mês.</p>
          </div>
        </div>
        <div className="mt-3">{creating ? form : <button type="button" onClick={() => setCreating(true)} className="h-10 w-full rounded-lg bg-fuchsia-600/80 text-sm font-semibold hover:bg-fuchsia-600">Criar meu cofrinho</button>}</div>
        {error && <p role="alert" className="mt-2 text-xs text-rose-200">{error}</p>}
      </section>
    );
  }

  return (
    <div id="cofrinho" className="scroll-mt-24">
      <Shelf title="Cofrinho dos sonhos" href="/dashboard#vyra-finance" hrefLabel="Finanças">
        {goals.map(g => {
          const pct = percentSaved(g.target_cents, g.saved_cents);
          const done = g.saved_cents >= g.target_cents;
          return (
            <ShelfCard key={g.id} tone={done ? "emerald" : "violet"}>
              <p className="text-[11px] uppercase tracking-wider text-violet-200">{emojiFor(g.title)} Cofrinho</p>
              <h3 className="mt-1 line-clamp-2 font-semibold">{g.title}</h3>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% guardado`}>
                <div className={`h-full rounded-full ${done ? "bg-emerald-400" : "bg-gradient-to-r from-fuchsia-400 to-violet-400"}`} style={{ width: `${Math.max(3, pct)}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-300">{brl(g.saved_cents)} de {brl(g.target_cents)} · {pct}%</p>
              {done ? <p className="mt-2 text-sm font-semibold text-emerald-200">🎉 Sonho garantido!</p>
                : <p className="mt-1 text-xs text-slate-400">Em 12 meses: {brl(monthlySaving(g.target_cents, g.saved_cents, 12))}/mês</p>}
              {!done && (adding === g.id ? (
                <div className="mt-2 flex gap-2">
                  <input autoFocus value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ guardado" aria-label="Quanto você guardou" className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.05] px-2 text-sm" />
                  <button type="button" disabled={busy} onClick={() => void save(g)} className="h-9 rounded-lg bg-violet-600 px-3 text-sm font-semibold disabled:opacity-50">OK</button>
                </div>
              ) : <button type="button" onClick={() => { setAdding(g.id); setAmount(""); setError(""); }} className="mt-auto pt-3 text-left text-xs font-semibold text-fuchsia-200">＋ Guardei dinheiro</button>)}
            </ShelfCard>
          );
        })}
        <ShelfCard tone="violet">
          {creating ? form : <button type="button" onClick={() => setCreating(true)} className="flex h-full min-h-28 w-full flex-col items-center justify-center gap-1 text-sm text-violet-100"><span aria-hidden="true" className="text-2xl">＋</span>Novo cofrinho</button>}
        </ShelfCard>
      </Shelf>
      {error && <p role="alert" className="mt-1 text-xs text-rose-200">{error}</p>}
      <p className="mt-1 text-[11px] text-slate-500">Os valores são só os que você anota; a MYRYRA não movimenta dinheiro. <Link href="/journey#nova" className="underline">Transformar em jornada</Link></p>
    </div>
  );
}
