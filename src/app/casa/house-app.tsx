"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PlanetTabs, { TabPanel, type PlanetTab } from "@/components/planet-tabs";
import { T, useLocale, useT } from "@/components/i18n";
import { HOUSE_LIMITS, splitItems } from "@/lib/household/rules";

// Organização compartilhada ("Casa"): tasks of the house and family with who is responsible,
// date, repetition and who already did what. Members only (RLS + functions in the database).
type Member = { userId: string; name: string; role: "owner" | "member" };
type Item = { id: string; text: string; done: boolean; doneBy: string | null };
type Task = { details: string | null; items: Item[]; id: string; title: string; assigneeId: string | null; dueOn: string | null; repeat: "none" | "daily" | "weekly" };
type Log = { id: number; title: string; userId: string | null; doneAt: string };
type House = { id: string; name: string; isOwner: boolean; members: Member[]; tasks: Task[]; log: Log[] };
type Data = { me: string; houses: House[] };

const TABS: PlanetTab[] = [
  { id: "tarefas", label: "Tarefas", icon: "✅", anchors: ["casa-tarefas"] },
  { id: "pessoas", label: "Pessoas", icon: "👥", anchors: ["casa-pessoas"] },
  { id: "historico", label: "Histórico", icon: "🕘", anchors: ["casa-historico"] },
];
const field = "min-h-11 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-slate-400 focus:border-violet-300 focus:outline-none";
const todaySP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  if (r.status === 401) { window.location.assign("/login?next=%2Fcasa"); throw new Error("login"); }
  if (!r.ok) throw new Error(data?.error ?? "Não foi possível agora. Tente de novo em instantes.");
  return data;
}

export default function HouseApp({ firstName }: { firstName: string }) {
  const t = useT();
  const locale = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [houseId, setHouseId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await call("/api/household", "GET") as Data;
      setData(d); setFailed(false);
      setHouseId(h => (h && d.houses.some(x => x.id === h) ? h : d.houses[0]?.id ?? null));
    } catch (e) { if ((e as Error).message !== "login") setFailed(true); }
  }, []);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) void load(); }); return () => { alive = false; }; }, [load]);

  // Coming back to the app (e.g. at the market): show what the others ticked meanwhile.
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [load]);

  /** Small list actions: no global "busy", so items can be ticked one after another. Returns false on failure. */
  const quiet = async (fn: () => Promise<unknown>) => {
    try { await fn(); setMsg(null); await load(); return true; } catch (e) { if ((e as Error).message !== "login") { setMsg((e as Error).message); void load(); } return false; }
  };

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true); setMsg(null);
    try { await fn(); await load(); if (ok) setMsg(ok); } catch (e) { if ((e as Error).message !== "login") setMsg((e as Error).message); } finally { setBusy(false); }
  }

  if (failed) return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300"><T>{"A Casa não carregou agora. Tente de novo em instantes."}</T></p>;
  if (!data) return <p role="status" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400"><T>{"Abrindo a casa..."}</T></p>;

  const house = data.houses.find(h => h.id === houseId) ?? null;
  if (!house || creating) return <CreateHouse firstName={firstName} canCancel={!!house} busy={busy} msg={msg} onCancel={() => setCreating(false)}
    onCreate={(name, me) => run(async () => { const r = await call("/api/household", "POST", { name, displayName: me }) as { id: string }; setHouseId(r.id); setCreating(false); })} />;

  const nameOf = (id: string | null) => house.members.find(m => m.userId === id)?.name ?? t("Sem responsável");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {data.houses.map(h => (
          <button key={h.id} type="button" aria-pressed={h.id === house.id} onClick={() => setHouseId(h.id)}
            className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${h.id === house.id ? "border-violet-300 bg-violet-500/25 text-white" : "border-white/15 text-slate-200"}`}>🏠 {h.name}</button>
        ))}
        {data.houses.length < 3 && <button type="button" onClick={() => setCreating(true)} className="min-h-10 rounded-full border border-dashed border-white/25 px-4 text-sm text-slate-300">＋ <T>{"Nova casa"}</T></button>}
      </div>
      {msg && <p role="status" className="rounded-xl border border-violet-300/30 bg-violet-500/10 p-3 text-sm text-violet-50">{t(msg)}</p>}
      <PlanetTabs tabs={TABS} label="Casa">
        <TabPanel id="tarefas"><Tasks house={house} me={data.me} busy={busy} nameOf={nameOf} locale={locale} run={run} quiet={quiet} /></TabPanel>
        <TabPanel id="pessoas"><People house={house} me={data.me} busy={busy} run={run} /></TabPanel>
        <TabPanel id="historico"><History house={house} me={data.me} nameOf={nameOf} locale={locale} /></TabPanel>
      </PlanetTabs>
    </div>
  );
}

function CreateHouse({ firstName, canCancel, busy, msg, onCreate, onCancel }: { firstName: string; canCancel: boolean; busy: boolean; msg: string | null; onCreate: (name: string, me: string) => void; onCancel: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [me, setMe] = useState(firstName);
  return (
    <section aria-labelledby="casa-nova" className="rounded-2xl border border-violet-400/30 bg-[#15132c] p-4">
      <h2 id="casa-nova" className="text-lg font-bold"><T>{"Crie a casa e chame quem divide as tarefas com você"}</T></h2>
      <ul className="mt-2 space-y-1 text-sm text-slate-300">
        <li>✅ <T>{"Cada tarefa com responsável, data e repetição (todo dia ou toda semana)."}</T></li>
        <li>👥 <T>{"Convide por link: família, quem mora junto, a diarista."}</T></li>
        <li>🕘 <T>{"Histórico de quem fez o quê, sem discussão."}</T></li>
      </ul>
      <label className="mt-4 block text-sm"><T>{"Nome da casa"}</T><input className={field + " mt-1"} value={name} maxLength={40} placeholder={t("Ex.: Casa da família Santos")} onChange={e => setName(e.target.value)} /></label>
      <label className="mt-3 block text-sm"><T>{"Como a casa vai chamar você"}</T><input className={field + " mt-1"} value={me} maxLength={40} placeholder={t("Seu nome ou apelido")} onChange={e => setMe(e.target.value)} /></label>
      {msg && <p role="alert" className="mt-3 text-sm text-rose-200">{t(msg)}</p>}
      <button type="button" disabled={busy || name.trim().length < 2 || !me.trim()} onClick={() => onCreate(name, me)} className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-violet-500 font-semibold disabled:opacity-50"><T>{busy ? "Criando..." : "Criar a casa"}</T></button>
      {canCancel && <button type="button" onClick={onCancel} className="mt-2 w-full text-sm text-slate-300 underline"><T>{"Cancelar"}</T></button>}
      <p className="mt-3 text-xs text-slate-400"><T>{"Recebeu um convite? Abra o link que mandaram para você."}</T></p>
    </section>
  );
}

function dueLabel(due: string | null, t: ReturnType<typeof useT>, locale: string) {
  if (!due) return null;
  const today = todaySP();
  if (due < today) return { text: t("Atrasada"), cls: "text-rose-200 border-rose-300/40" };
  if (due === today) return { text: t("Hoje"), cls: "text-amber-100 border-amber-300/40" };
  if (due === addDays(today, 1)) return { text: t("Amanhã"), cls: "text-sky-100 border-sky-300/30" };
  return { text: new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(due + "T12:00:00Z")), cls: "text-slate-200 border-white/15" };
}

function Tasks({ house, me, busy, nameOf, locale, run, quiet }: { quiet: (fn: () => Promise<unknown>) => Promise<boolean>; house: House; me: string; busy: boolean; nameOf: (id: string | null) => string; locale: string; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const t = useT();
  const [filter, setFilter] = useState<"mine" | "all" | "nobody">("all");
  const [edit, setEdit] = useState<Task | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [unfinished, setUnfinished] = useState<string | null>(null);
  const list = useMemo(() => house.tasks.filter(x => filter === "all" ? true : filter === "mine" ? x.assigneeId === me : !x.assigneeId), [house.tasks, filter, me]);
  return (
    <section id="casa-tarefas" aria-label={t("Tarefas da casa")} className="space-y-3">
      {edit ? <TaskForm key={edit === "new" ? "new" : edit.id} house={house} task={edit === "new" ? null : edit} busy={busy} onClose={() => setEdit(null)}
        onSave={(v) => run(async () => { await call(`/api/household/${house.id}/tasks`, "POST", v); setEdit(null); })}
        onDelete={(id) => run(async () => { await call(`/api/household/tasks/${id}`, "DELETE"); setEdit(null); }, t("Tarefa apagada."))} />
        : <button type="button" onClick={() => setEdit("new")} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-violet-500 font-semibold">＋ <T>{"Nova tarefa"}</T></button>}
      <div className="flex gap-2" role="group" aria-label={t("Filtrar tarefas")}>
        {([["all", "Todas"], ["mine", "Minhas"], ["nobody", "Sem responsável"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${filter === id ? "border-violet-300 bg-violet-500/25 text-white" : "border-white/15 text-slate-300"}`}><T>{label}</T></button>
        ))}
      </div>
      {!list.length && <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300"><T>{filter === "mine" ? "Nada com você agora. 🎉" : "Nenhuma tarefa aberta. Crie a primeira: louça, lixo, mercado, contas..."}</T></p>}
      <ul className="space-y-2">
        {list.map(task => {
          const due = dueLabel(task.dueOn, t, locale);
          const left = task.items.filter(i => !i.done).length;
          const expanded = open === task.id;
          const finish = () => { setUnfinished(null); void run(() => call(`/api/household/tasks/${task.id}/done`, "POST"), task.repeat === "none" ? t("Feito! Foi para o histórico.") : t("Feito! Ela volta na próxima data.")); };
          return (
            <li key={task.id} className="rounded-xl border border-white/10 bg-[#15132c] p-3">
              <div className="flex items-center gap-3">
                <button type="button" disabled={busy} aria-label={t("Marcar como feita: {task}", { task: task.title })}
                  onClick={() => { if (left) { setOpen(task.id); setUnfinished(task.id); } else finish(); }}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-emerald-300/60 text-emerald-200 hover:bg-emerald-400/15 disabled:opacity-50">✓</button>
                <button type="button" aria-expanded={expanded} onClick={() => { setUnfinished(null); setOpen(expanded ? null : task.id); }} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">{task.title}</span>
                    {task.details && !expanded && <span className="mt-0.5 block truncate text-xs text-slate-300">{task.details}</span>}
                    <span className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                      <span className={`rounded-full border px-2 py-0.5 ${task.assigneeId === me ? "border-violet-300/50 text-violet-100" : "border-white/15 text-slate-300"}`}>👤 {task.assigneeId === me ? t("Você") : nameOf(task.assigneeId)}</span>
                      {due && <span className={`rounded-full border px-2 py-0.5 ${due.cls}`}>📅 {due.text}</span>}
                      {task.repeat !== "none" && <span className="rounded-full border border-white/15 px-2 py-0.5 text-slate-300">🔁 <T>{task.repeat === "daily" ? "Todo dia" : "Toda semana"}</T></span>}
                      {task.items.length > 0 && <span className="rounded-full border border-white/15 px-2 py-0.5 text-slate-300">📝 {t("{done} de {total} itens", { done: task.items.length - left, total: task.items.length })}</span>}
                    </span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-slate-400">{expanded ? "▴" : "▾"}</span>
                </button>
              </div>
              {expanded && (
                <div className="mt-3 border-t border-white/10 pt-3">
                  {unfinished === task.id && left > 0 && (
                    <div role="alert" className="mb-3 rounded-xl border border-amber-300/40 p-3 text-sm text-amber-100">
                      {t(left === 1 ? "Falta {n} item da lista." : "Faltam {n} itens da lista.", { n: left })}
                      <button type="button" disabled={busy} onClick={finish} className="ml-2 font-semibold underline"><T>{"Concluir mesmo assim"}</T></button>
                    </div>
                  )}
                  {task.details && <p className="mb-3 whitespace-pre-wrap break-words text-sm text-slate-200">{task.details}</p>}
                  <TaskItems task={task} me={me} nameOf={nameOf} quiet={quiet} />
                  <button type="button" onClick={() => { setEdit(task); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="mt-3 min-h-10 rounded-xl border border-white/15 px-4 text-sm text-slate-200">✏️ <T>{"Editar tarefa"}</T></button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The list of a task (groceries, what to take, steps): anyone in the house adds, ticks and removes. */
function TaskItems({ task, me, nameOf, quiet }: { task: Task; me: string; nameOf: (id: string | null) => string; quiet: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const t = useT();
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  // What was just tapped shows at once; the entry goes away when the server answers.
  const [pending, setPending] = useState<Record<string, boolean | "gone">>({});
  const act = async (id: string, next: boolean | "gone", fn: () => Promise<unknown>) => {
    setPending(p => ({ ...p, [id]: next }));
    await quiet(fn);
    setPending(p => { const q = { ...p }; delete q[id]; return q; });
  };
  const add = async () => {
    const items = splitItems(text);
    if (!items.length || adding) return;
    setAdding(true);
    if (await quiet(() => call(`/api/household/tasks/${task.id}/items`, "POST", { items }))) setText("");
    setAdding(false);
  };
  return (
    <div>
      <ul aria-label={t("Lista de itens")} className="space-y-1">
        {task.items.filter(i => pending[i.id] !== "gone").map(i => {
          const wait = i.id in pending;
          const done = wait ? pending[i.id] === true : i.done;
          return (
            <li key={i.id} className="flex items-center gap-2">
              <button type="button" role="checkbox" aria-checked={done} disabled={wait} onClick={() => void act(i.id, !done, () => call(`/api/household/items/${i.id}`, "PATCH", { done: !done }))} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left text-sm">
                <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-xs ${done ? "border-emerald-300/60 bg-emerald-400/15 text-emerald-200" : "border-white/25"}`}>{done ? "✓" : ""}</span>
                <span className={`min-w-0 break-words ${done ? "text-slate-400 line-through" : "text-white"}`}>{i.text}</span>
                {done && !wait && i.doneBy && i.doneBy !== me && <span className="shrink-0 text-[11px] text-slate-400">{nameOf(i.doneBy)}</span>}
              </button>
              <button type="button" disabled={wait} aria-label={t("Tirar da lista: {item}", { item: i.text })} onClick={() => void act(i.id, "gone", () => call(`/api/household/items/${i.id}`, "DELETE"))} className="grid h-11 w-9 shrink-0 place-items-center text-slate-400">✕</button>
            </li>
          );
        })}
      </ul>
      {task.items.length < HOUSE_LIMITS.items && (
        <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); void add(); }}>
          <input className={field + " min-w-0 flex-1"} value={text} maxLength={1000} enterKeyHint="done" placeholder={t("Adicionar item: arroz, leite...")} aria-label={t("Adicionar item à lista")} onChange={e => setText(e.target.value)} />
          <button type="submit" disabled={adding || !text.trim()} aria-label={t("Adicionar")} className="min-h-11 shrink-0 rounded-xl bg-violet-500 px-4 text-sm font-semibold disabled:opacity-50">＋</button>
        </form>
      )}
    </div>
  );
}

function TaskForm({ house, task, busy, onSave, onDelete, onClose }: { house: House; task: Task | null; busy: boolean; onSave: (v: Record<string, unknown>) => void; onDelete: (id: string) => void; onClose: () => void }) {
  const t = useT();
  const [title, setTitle] = useState(task?.title ?? "");
  const [details, setDetails] = useState(task?.details ?? "");
  const [items, setItems] = useState("");
  const [assignee, setAssignee] = useState(task?.assigneeId ?? "");
  const [due, setDue] = useState(task?.dueOn ?? "");
  const [repeat, setRepeat] = useState<Task["repeat"]>(task?.repeat ?? "none");
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="rounded-2xl border border-violet-400/30 bg-[#15132c] p-4">
      <p className="text-sm font-bold"><T>{task ? "Editar tarefa" : "Nova tarefa"}</T></p>
      <input className={field + " mt-2"} value={title} maxLength={120} autoFocus placeholder={t("Ex.: Lavar a louça do jantar")} aria-label={t("Tarefa")} onChange={e => setTitle(e.target.value)} />
      <label className="mt-2 block text-xs text-slate-300"><T>{"Descrição (opcional)"}</T>
        <textarea className={field + " mt-1 py-2"} rows={2} value={details} maxLength={HOUSE_LIMITS.detailsMax} placeholder={t("Ex.: no mercado da esquina, até as 18h")} onChange={e => setDetails(e.target.value)} />
      </label>
      {!task && <label className="mt-2 block text-xs text-slate-300"><T>{"Lista de itens (opcional): um por linha"}</T>
        <textarea className={field + " mt-1 py-2"} rows={4} value={items} maxLength={8000} placeholder={t("Arroz\nLeite\nPão")} onChange={e => setItems(e.target.value)} />
      </label>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-300"><T>{"Responsável"}</T>
          <select className={field + " mt-1"} value={assignee} onChange={e => setAssignee(e.target.value)}>
            <option value="">{t("Ninguém ainda")}</option>
            {house.members.map(m => <option key={m.userId} value={m.userId}>{m.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-300"><T>{"Data"}</T><input type="date" className={field + " mt-1"} value={due} onChange={e => setDue(e.target.value)} /></label>
      </div>
      <label className="mt-2 block text-xs text-slate-300"><T>{"Repetir"}</T>
        <select className={field + " mt-1"} value={repeat} onChange={e => setRepeat(e.target.value as Task["repeat"])}>
          <option value="none">{t("Não repetir")}</option><option value="daily">{t("Todo dia")}</option><option value="weekly">{t("Toda semana")}</option>
        </select>
      </label>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy || !title.trim()} onClick={() => onSave({ taskId: task?.id, title, details, items: task ? [] : splitItems(items), assigneeId: assignee || null, dueOn: due || null, repeat })} className="min-h-11 flex-1 rounded-xl bg-violet-500 text-sm font-semibold disabled:opacity-50"><T>{busy ? "Salvando..." : "Salvar"}</T></button>
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm text-slate-200"><T>{"Cancelar"}</T></button>
      </div>
      {task && (confirmDelete
        ? <button type="button" disabled={busy} onClick={() => onDelete(task.id)} className="mt-3 w-full text-sm font-semibold text-rose-200 underline"><T>{"Confirmar: apagar esta tarefa"}</T></button>
        : <button type="button" onClick={() => setConfirmDelete(true)} className="mt-3 w-full text-xs text-slate-400 underline"><T>{"Apagar tarefa"}</T></button>)}
    </div>
  );
}

function People({ house, me, busy, run }: { house: House; me: string; busy: boolean; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const t = useT();
  const [link, setLink] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [weekAgo, setWeekAgo] = useState(0);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) setWeekAgo(Date.now() - 7 * 86_400_000); }); return () => { alive = false; }; }, []);
  const score = (id: string) => house.log.filter(l => l.userId === id && Date.parse(l.doneAt) >= weekAgo).length;
  const share = async () => {
    if (!link) return;
    const text = t("Entra na nossa casa na MYRYRA para dividirmos as tarefas: {link}", { link });
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(link); } catch { /* ignore */ }
  };
  return (
    <section id="casa-pessoas" aria-label={t("Pessoas da casa")} className="space-y-3">
      <ul className="space-y-2">
        {house.members.map(m => (
          <li key={m.userId} className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#15132c] p-3">
            <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-500/25 font-bold">{m.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1 text-sm"><strong className="block text-white">{m.name}{m.userId === me ? ` (${t("você")})` : ""}</strong>
              <span className="text-xs text-slate-300">{m.role === "owner" ? t("Criou a casa") : t("Participa")} · {t(score(m.userId) === 1 ? "{n} feita na semana" : "{n} feitas na semana", { n: score(m.userId) })}</span></span>
            {/* who created the house leaves last (the database enforces it too) */}
            {((m.userId === me && !(house.isOwner && house.members.length > 1)) || (house.isOwner && m.userId !== me)) && (confirm === m.userId
              ? <button type="button" disabled={busy} onClick={() => void run(() => call(`/api/household/${house.id}/members/${m.userId}`, "DELETE").then(() => setLink(null)), m.userId === me ? t("Você saiu da casa.") : t("Pessoa removida."))} className="text-xs font-semibold text-rose-200 underline"><T>{"Confirmar"}</T></button>
              : <button type="button" onClick={() => setConfirm(m.userId)} className="text-xs text-slate-400 underline"><T>{m.userId === me ? "Sair" : "Remover"}</T></button>)}
          </li>
        ))}
      </ul>
      {house.members.length < 8 && (
        <div className="rounded-2xl border border-emerald-300/30 bg-emerald-500/[0.06] p-4">
          <p className="text-sm font-bold"><T>{"Chamar alguém para a casa"}</T></p>
          <p className="mt-1 text-xs text-slate-300"><T>{"Um link só para o grupo todo: vale por 7 dias e até a casa ter 8 pessoas. Cada uma entra com a própria conta grátis."}</T></p>
          {!link ? (
            <button type="button" disabled={busy} onClick={() => void run(async () => { const r = await call(`/api/household/${house.id}/invite`, "POST") as { link: string }; setLink(r.link); })} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-500 text-sm font-bold text-emerald-950 disabled:opacity-50"><T>{"Criar link de convite"}</T></button>
          ) : (
            <div className="mt-3 space-y-2">
              <input readOnly value={link} className={field} aria-label={t("Link de convite")} onFocus={e => e.currentTarget.select()} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => void share()} className="min-h-11 rounded-xl bg-emerald-500 text-sm font-bold text-emerald-950"><T>{"Compartilhar"}</T></button>
                <a href={`https://wa.me/?text=${encodeURIComponent(t("Entra na nossa casa na MYRYRA para dividirmos as tarefas: {link}", { link }))}`} target="_blank" rel="noopener noreferrer" className="grid min-h-11 place-items-center rounded-xl border border-emerald-300/40 text-sm font-semibold text-emerald-100">WhatsApp</a>
              </div>
              <button type="button" disabled={busy} onClick={() => void run(async () => { await call(`/api/household/${house.id}/invite`, "DELETE"); setLink(null); }, t("Link desativado. Quem já entrou continua na casa."))} className="min-h-11 w-full text-xs text-slate-300 underline disabled:opacity-50"><T>{"Desativar este link"}</T></button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function History({ house, me, nameOf, locale }: { house: House; me: string; nameOf: (id: string | null) => string; locale: string }) {
  const t = useT();
  const fmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  if (!house.log.length) return <p id="casa-historico" className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300"><T>{"Quando alguém marcar uma tarefa como feita, ela aparece aqui."}</T></p>;
  return (
    <ul id="casa-historico" aria-label={t("Histórico da casa")} className="space-y-2">
      {house.log.map(l => (
        <li key={l.id} className="rounded-xl border border-white/10 bg-[#15132c] p-3 text-sm">
          <strong className="text-white">{l.userId === me ? t("Você") : l.userId ? nameOf(l.userId) : t("Alguém que saiu")}</strong> <span className="text-slate-300"><T>{"fez"}</T></span> <span className="text-white">“{l.title}”</span>
          <span className="block text-xs text-slate-400">{fmt.format(new Date(l.doneAt))}</span>
        </li>
      ))}
    </ul>
  );
}
