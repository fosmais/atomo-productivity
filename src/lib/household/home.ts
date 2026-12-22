// Casa on the Você screen: which house and which tasks matter to this person now (pure, tested).
type Task = { id: string; title: string; assigneeId: string | null; dueOn: string | null; items?: { done: boolean }[] };
type House = { id: string; name: string; members: { userId: string; name: string }[]; tasks: Task[] };
export type HouseSummary = {
  name: string; alone: boolean; more: number;
  tasks: { id: string; title: string; mine: boolean; assignee: string | null; today: boolean; late: boolean; done: number; total: number }[];
};

const todaySP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** The house with most to do for this person; at most 3 tasks: late, then today, then mine, then the rest. */
export function homeHouse(data: { me: string; houses: House[] }, today = todaySP()): HouseSummary | null {
  if (!data?.houses?.length) return null;
  const rank = (x: Task) => (x.dueOn && x.dueOn < today ? 0 : x.dueOn === today ? 1 : x.assigneeId === data.me ? 2 : 3);
  const urgent = (h: House) => h.tasks.filter(x => rank(x) < 3).length;
  const house = [...data.houses].sort((a, b) => urgent(b) - urgent(a) || b.tasks.length - a.tasks.length)[0];
  const sorted = house.tasks.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(o => o.x);
  return {
    name: house.name, alone: house.members.length < 2, more: Math.max(0, sorted.length - 3),
    tasks: sorted.slice(0, 3).map(x => ({
      id: x.id, title: x.title, mine: x.assigneeId === data.me, assignee: house.members.find(m => m.userId === x.assigneeId)?.name ?? null,
      today: x.dueOn === today, late: !!x.dueOn && x.dueOn < today, done: (x.items ?? []).filter(i => i.done).length, total: (x.items ?? []).length,
    })),
  };
}
