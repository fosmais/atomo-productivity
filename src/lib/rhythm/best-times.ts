/** "Agenda que aprende com você": when does this person actually finish missions? Pure. */
export type Slot = { weekday: number; hour: number; count: number };
const SP = 3 * 3_600_000;
export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function bestSlots(completedIso: string[], minSamples = 5): { enough: boolean; samples: number; slots: Slot[] } {
  const counts = new Map<string, Slot>();
  let samples = 0;
  for (const iso of completedIso) {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) continue;
    const d = new Date(ms - SP);
    const key = `${d.getUTCDay()}-${d.getUTCHours()}`;
    const s = counts.get(key) ?? { weekday: d.getUTCDay(), hour: d.getUTCHours(), count: 0 };
    s.count++; counts.set(key, s); samples++;
  }
  const slots = [...counts.values()].filter(s => s.count >= 2).sort((a, b) => b.count - a.count || a.weekday - b.weekday || a.hour - b.hour).slice(0, 3);
  return { enough: samples >= minSamples && slots.length > 0, samples, slots };
}

/** Next free occurrence (30 min) of one of the best slots in the next 14 days, at least 1h from now. */
export function nextFreeSlot(slots: Slot[], busy: { start: number; end: number }[], nowMs: number): string | null {
  const candidates: number[] = [];
  for (let day = 0; day < 14; day++) {
    for (const s of slots) {
      const local = new Date(nowMs - SP + day * 86_400_000);
      if (local.getUTCDay() !== s.weekday) continue;
      const startMs = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), s.hour, 0) + SP;
      if (startMs < nowMs + 3_600_000) continue;
      if (busy.some(b => startMs < b.end && startMs + 30 * 60_000 > b.start)) continue;
      candidates.push(startMs);
    }
  }
  candidates.sort((a, b) => a - b);
  return candidates.length ? new Date(candidates[0]).toISOString() : null;
}

export function describe(slots: Slot[]) {
  const parts = slots.slice(0, 2).map(s => `${WEEKDAYS[s.weekday]} às ${s.hour}h`);
  return parts.length === 2 ? `${parts[0]} e ${parts[1]}` : parts[0] ?? "";
}
