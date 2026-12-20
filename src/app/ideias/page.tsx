"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import UniverseNav from "@/components/universe-nav";
import PlanetHeader, { PAGE_WIDTH } from "@/components/planet-header";
import { createClient } from "@/lib/supabase/client";
import { saveCloudPlan } from "@/lib/plan-cloud";

type Idea = { id: string; body: string; status: "capturada" | "planejada" | "arquivada"; created_at: string };
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** #64 Ideias: anote em segundos; quando quiser, a MIKA transforma em plano ou vira tarefa (sempre com a sua confirmação). */
export default function IdeasPage() {
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const { data, error } = await createClient().from("myryra_ideas").select("id,body,status,created_at").order("created_at", { ascending: false }).limit(200);
    if (error) { setIdeas([]); setMessage("Não foi possível carregar suas ideias agora."); return; }
    setIdeas((data ?? []) as Idea[]);
  }
  useEffect(() => {
    let alive = true;
    void (async () => { if (alive) await load(); })();
    return () => { alive = false; };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pt-BR");
    return (ideas ?? []).filter(i => (showArchived ? i.status === "arquivada" : i.status !== "arquivada") && (!q || i.body.toLocaleLowerCase("pt-BR").includes(q)));
  }, [ideas, query, showArchived]);

  async function capture() {
    const body = text.trim();
    if (body.length < 2) return;
    setBusy("new"); setMessage("");
    const { error } = await createClient().from("myryra_ideas").insert({ body: body.slice(0, 2000) });
    setBusy("");
    if (error) { setMessage("Não foi possível guardar agora."); return; }
    setText(""); setMessage("💡 Ideia guardada."); await load();
  }
  async function update(id: string, patch: Partial<Pick<Idea, "body" | "status">>) {
    setBusy(id); setMessage("");
    const { error } = await createClient().from("myryra_ideas").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    setBusy("");
    if (error) { setMessage("Não foi possível salvar agora."); return false; }
    await load(); return true;
  }
  async function remove(i: Idea) {
    if (!window.confirm("Apagar esta ideia de vez? Isso não pode ser desfeito. (Se quiser só tirar da lista, use Arquivar.)")) return;
    setBusy(i.id);
    const { error } = await createClient().from("myryra_ideas").delete().eq("id", i.id);
    setBusy("");
    if (error) { setMessage("Não foi possível apagar agora."); return; }
    await load();
  }
  async function toTask(i: Idea) {
    if (!window.confirm("Criar uma tarefa com esta ideia (lista \"Ideias\", sem prazo)?")) return;
    setBusy(i.id);
    try {
      await saveCloudPlan("Ideias", [{ title: i.body.slice(0, 200), priority: "Normal", dueDate: null, completed: false }]);
      await update(i.id, { status: "planejada" });
      setMessage("Tarefa criada na lista \"Ideias\" (Organiza › Tarefas).");
    } catch { setMessage("Não foi possível criar a tarefa agora."); setBusy(""); }
  }
  async function toPlan(i: Idea) {
    await update(i.id, { status: "planejada" });
    window.location.href = "/journey?goal=" + encodeURIComponent(i.body.slice(0, 200)) + "#journey-create";
  }

  return (
    <main className="min-h-dvh bg-[#070b1a] px-3 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 text-white sm:px-6 lg:pt-0 lg:pb-8">
      <UniverseNav active="voce" />
      <div className={`${PAGE_WIDTH} space-y-5`}>
        <Link href="/hoje" className="text-sm text-violet-300">← Voltar</Link>
        <PlanetHeader planet="voce" mascot title="Minhas ideias" subtitle="Anote em segundos. Quando quiser, a MIKA transforma em plano, ou vira tarefa." />
        <section aria-labelledby="new-idea" className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] p-4">
          <h2 id="new-idea" className="font-bold">💡 Nova ideia</h2>
          <label htmlFor="idea-text" className="sr-only">Sua ideia</label>
          <textarea id="idea-text" value={text} maxLength={2000} rows={3} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void capture(); }} placeholder="Ex.: abrir um brechó online, aprender a tocar violão, viagem para o Chile em 2027..." className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.05] p-3 text-sm text-white placeholder:text-slate-500" />
          <div className="mt-2 flex items-center justify-between gap-2"><span className="text-[11px] text-slate-400">Só você vê suas ideias.</span><button type="button" disabled={busy === "new" || text.trim().length < 2} onClick={() => void capture()} className="min-h-11 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-amber-950 disabled:opacity-50">{busy === "new" ? "Guardando..." : "Guardar ideia"}</button></div>
        </section>
        {message && <p role="status" className="text-sm text-emerald-200">{message}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="idea-search" className="sr-only">Buscar ideias</label>
          <input id="idea-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar nas ideias" className="h-10 flex-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm" />
          <button type="button" aria-pressed={showArchived} onClick={() => setShowArchived(v => !v)} className="h-10 rounded-lg border border-white/15 px-3 text-xs">{showArchived ? "Ver ideias ativas" : "Ver arquivadas"}</button>
        </div>
        {ideas === null ? <p className="text-sm text-slate-400">Carregando...</p> : visible.length === 0 ? <p className="text-sm text-slate-400">{showArchived ? "Nenhuma ideia arquivada." : query ? "Nada encontrado." : "Sua primeira ideia aparece aqui."}</p> : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visible.map(i => (
              <li key={i.id} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
                <p className="text-[11px] text-slate-400">{when(i.created_at)}{i.status === "planejada" && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-200">Em plano</span>}</p>
                {editing?.id === i.id ? (
                  <><label htmlFor={`edit-${i.id}`} className="sr-only">Editar ideia</label><textarea id={`edit-${i.id}`} value={editing.body} maxLength={2000} rows={3} onChange={e => setEditing({ id: i.id, body: e.target.value })} className="mt-2 w-full rounded-lg border border-white/15 bg-white/[0.05] p-2" />
                    <div className="mt-2 flex gap-2"><button type="button" disabled={busy === i.id || editing.body.trim().length < 2} onClick={async () => { if (await update(i.id, { body: editing.body.trim().slice(0, 2000) })) setEditing(null); }} className="min-h-10 rounded-lg bg-violet-600 px-3 text-xs font-semibold">Salvar</button><button type="button" onClick={() => setEditing(null)} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs">Cancelar</button></div></>
                ) : <p className="mt-2 flex-1 whitespace-pre-line text-slate-100">{i.body}</p>}
                {editing?.id !== i.id && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {i.status !== "arquivada" && <button type="button" disabled={!!busy} onClick={() => void toPlan(i)} className="min-h-10 rounded-lg bg-violet-600 px-3 text-xs font-semibold">✨ Criar plano com a MIKA</button>}
                    {i.status !== "arquivada" && <button type="button" disabled={!!busy} onClick={() => void toTask(i)} className="min-h-10 rounded-lg border border-white/20 px-3 text-xs">Virar tarefa</button>}
                    <button type="button" disabled={!!busy} onClick={() => setEditing({ id: i.id, body: i.body })} className="min-h-10 rounded-lg px-2 text-xs text-slate-300 hover:bg-white/5">Editar</button>
                    <button type="button" disabled={!!busy} onClick={() => void update(i.id, { status: i.status === "arquivada" ? "capturada" : "arquivada" })} className="min-h-10 rounded-lg px-2 text-xs text-slate-300 hover:bg-white/5">{i.status === "arquivada" ? "Desarquivar" : "Arquivar"}</button>
                    <button type="button" disabled={!!busy} onClick={() => void remove(i)} aria-label="Apagar ideia" className="min-h-10 rounded-lg px-2 text-xs text-rose-200 hover:bg-rose-500/10">Apagar</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
