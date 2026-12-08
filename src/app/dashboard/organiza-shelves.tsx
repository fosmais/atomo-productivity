"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Shelf, ShelfCard } from "@/components/shelf";
import { getCloudPlans } from "@/lib/plan-cloud";
import { getCloudEvents, type CalendarEvent } from "@/lib/event-cloud";

type DueTask = { id: string; title: string; plan: string; dueDate: string | null; priority: string };
const tz = "America/Sao_Paulo";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
const hhmm = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Organiza, "formato Amazon": what needs attention now, before the full modules. Read-only. */
export default function OrganizaShelves({ emptyState = null }: { emptyState?: ReactNode }) {
  const [tasks, setTasks] = useState<DueTask[] | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      const t = today();
      void getCloudPlans().then(plans => {
        if (!alive) return;
        const due = plans.flatMap(p => p.tasks.filter(x => !x.completed && (x.dueDate ? x.dueDate <= t : x.priority === "Alta"))
          .map((x, i) => ({ id: x.id ?? `${p.id}-${i}`, title: x.title, plan: p.name, dueDate: x.dueDate ?? null, priority: x.priority })))
          .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")).slice(0, 10);
        setTasks(due);
      }).catch(() => { if (alive) setTasks([]); });
      void getCloudEvents().then(list => {
        if (!alive) return;
        const now = Date.now(), week = now + 7 * 86_400_000;
        setEvents(list.filter(e => { const s = Date.parse(e.startsAt); return s >= now && s <= week; }).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 8));
      }).catch(() => { if (alive) setEvents([]); });
    };
    load();
    window.addEventListener("myryra:tasks-updated", load);
    return () => { alive = false; window.removeEventListener("myryra:tasks-updated", load); };
  }, []);
  const t = today();
  if (tasks === null || events === null) return null;
  if (!tasks.length && !events.length) return <>{emptyState}</>;
  return (
    <div className="space-y-5">
      {tasks && tasks.length > 0 && (
        <Shelf title="Precisa de atenção" href="#vyra-tasks" hrefLabel="Todas as tarefas">
          {tasks.map(x => (
            <ShelfCard key={x.id} href="#vyra-tasks" tone={x.dueDate && x.dueDate < t ? "amber" : "violet"}>
              <p className="truncate text-[11px] uppercase tracking-wider text-violet-200">{x.dueDate ? (x.dueDate < t ? "Atrasada" : "Hoje") : "Prioridade alta"} · {x.plan}</p>
              <h3 className="mt-1 line-clamp-3 font-semibold">{x.title}</h3>
            </ShelfCard>
          ))}
        </Shelf>
      )}
      {events && events.length > 0 && (
        <Shelf title="Próximos 7 dias" href="#vyra-calendar" hrefLabel="Agenda">
          {events.map(e => (
            <ShelfCard key={e.id} href="#vyra-calendar" tone="sky">
              <p className="text-[11px] capitalize text-sky-200">{hhmm(e.startsAt)}</p>
              <h3 className="mt-1 line-clamp-3 font-semibold">{e.title}</h3>
              {e.location && <p className="mt-1 truncate text-xs text-slate-400">{e.location}</p>}
            </ShelfCard>
          ))}
        </Shelf>
      )}
    </div>
  );
}
