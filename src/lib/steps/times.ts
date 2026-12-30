/** "Quando você vai fazer?": three quick choices that are always in the future, in the person's own clock. */
export type QuickTime = { id: "hour" | "tonight" | "morning" | "lunch"; label: string; at: Date };

export function quickTimes(now = new Date()): QuickTime[] {
  const at = (days: number, h: number, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m);
  const soon = new Date(now.getTime() + 3_600_000); soon.setSeconds(0, 0);
  // Before dawn "amanhã cedo" would skip the morning the person is about to live.
  const day = now.getHours() < 5 ? 0 : 1;
  return [
    now.getHours() < 19 && now.getHours() >= 5 ? { id: "tonight", label: "Hoje à noite", at: at(0, 20) } : { id: "hour", label: "Daqui a 1 hora", at: soon },
    { id: "morning", label: day ? "Amanhã cedo" : "Hoje cedo", at: at(day, 9) },
    { id: "lunch", label: day ? "Amanhã no almoço" : "Hoje no almoço", at: at(day, 12, 30) },
  ];
}
/** Value for <input type="datetime-local"> in the person's clock. */
export function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
