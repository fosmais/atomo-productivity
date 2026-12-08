/**
 * Parse a pt-BR amount typed by a person into cents.
 * Accepts 7.000,00 · 7000 · 7000,50 · 7000.50 · R$ 7.000. Never guesses
 * ambiguous grouping: "7,000" or "7.000" count as thousands only with exactly
 * three digits after the separator.
 */
export function parseCents(input: string, allowZero = false): number | null {
  const raw = input.trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!raw) return null;
  let normalized: string;
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)) normalized = raw.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(raw)) normalized = raw.replace(/,/g, "");
  else if (/^\d+(?:[.,]\d{1,2})?$/.test(raw)) normalized = raw.replace(",", ".");
  else return null;
  const [integer, fraction = ""] = normalized.split(".");
  const cents = Number(integer) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && (allowZero ? cents >= 0 : cents > 0) && cents <= 100000000000 ? cents : null;
}

export const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
