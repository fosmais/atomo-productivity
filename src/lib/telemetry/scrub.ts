/** Remove personal data from an error text before it is logged (emails, long numbers, tokens). Pure. */
export function scrub(text: unknown, max = 300): string {
  return String(text ?? "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:eyJ[\w-]+\.[\w-]+\.[\w-]+|[A-Za-z0-9_-]{32,})\b/g, "[token]")
    .replace(/\d{6,}/g, "[n]")
    .replace(/[\u0000-\u001f]/g, " ")
    .slice(0, max);
}

/** Only the path of a same-site URL; query strings may carry personal data. */
export function pathOnly(url: unknown): string {
  try { return new URL(String(url ?? ""), "https://www.myryra.com").pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id").slice(0, 120); }
  catch { return ""; }
}
