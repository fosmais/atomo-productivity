/** How many missions the AI writes per week: follows the days the person has, within a size the AI answers in time. */
export function missionsPerWeek(weeks: number, daysPerWeek = 3): number {
  const byDays = Math.min(7, Math.max(2, Math.round(daysPerWeek)));
  return Math.max(1, Math.min(byDays, Math.floor(48 / weeks)));
}
