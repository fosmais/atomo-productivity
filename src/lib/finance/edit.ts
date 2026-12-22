/** Rules for editing a finance record already saved (same limits as the database). Pure. */
export function positiveCents(value: string): number | null {
  const input = value.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  const plain = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(input) ? input.replace(/\./g, "").replace(",", ".") : /^\d+(?:[.,]\d{1,2})?$/.test(input) ? input.replace(",", ".") : null;
  if (plain === null) return null;
  const [whole, decimal = ""] = plain.split(".");
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100_000_000_000 ? cents : null;
}
export const centsToInput = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;

export type FinanceEdit = { name: string; cents: number; choice: string; date: string | null };
export function checkEdit(raw: { name: string; amount: string; choice: string; date?: string }, choices: readonly string[]): FinanceEdit | { error: string } {
  const name = raw.name.trim();
  const cents = positiveCents(raw.amount);
  if (!name || name.length > 100) return { error: "Informe uma descrição de até 100 caracteres." };
  if (cents === null) return { error: "Informe um valor positivo. Ex.: 3.999,00." };
  if (!choices.includes(raw.choice)) return { error: "Escolha uma opção válida." };
  if (raw.date !== undefined) {
    const d = new Date(`${raw.date}T12:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw.date) return { error: "Informe uma data válida." };
  }
  return { name, cents, choice: raw.choice, date: raw.date ?? null };
}
