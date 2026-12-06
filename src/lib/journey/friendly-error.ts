/** One clear sentence for the user: no repeated context, no raw server wording on 5xx. */
export function friendlyJourneyError(context: string, detail: string, status: number): string {
  const clean = (t: string) => t.trim().replace(/[.:\s]+$/, "").toLowerCase();
  if (status >= 500 && (!detail || clean(detail) === clean(context)))
    return context + ". Tente de novo em instantes; se continuar, fale com o suporte.";
  if (!detail) return context + ". Tente novamente.";
  if (clean(detail).startsWith(clean(context))) return detail;
  return context + ": " + detail;
}
