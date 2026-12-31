// Notices in the Android app (version 4+): the page asks, the app answers. Pure helpers, unit-tested without React Native.

export type PushAction = "state" | "enable" | "settings";
export type PushRequest = { id: string; action: PushAction };
export type PushAnswer = { permission: "granted" | "undetermined" | "denied"; device: { kind: "token"; id: string } | null };

/** Only MYRYRA pages may talk to the app; anything else is ignored. */
export function parsePushRequest(data: string, pageUrl: string, hosts: Set<string>): PushRequest | null {
  try {
    const page = new URL(pageUrl);
    if (page.protocol !== "https:" || !hosts.has(page.hostname.toLowerCase())) return null;
    const m = JSON.parse(data) as Record<string, unknown>;
    if (m.type !== "myryra:push" || typeof m.id !== "string" || !/^[0-9-]{3,40}$/.test(m.id)) return null;
    return m.action === "state" || m.action === "enable" || m.action === "settings" ? { id: m.id, action: m.action } : null;
  } catch { return null; }
}

/** Script that delivers the answer to the page. */
export function answerScript(id: string, answer: PushAnswer): string {
  return `window.dispatchEvent(new CustomEvent("myryra:native-push",{detail:${JSON.stringify({ id, ...answer }).replace(/</g, "\\u003c")}}));true;`;
}

/** Page a tapped notice opens: always inside MYRYRA. */
export function noticeUrl(data: unknown, base: string): string | null {
  const path = data && typeof data === "object" ? (data as Record<string, unknown>).url : null;
  if (typeof path !== "string" || !path.startsWith("/") || path.length > 1000) return null;
  try {
    const target = new URL(path, base);
    return target.origin === new URL(base).origin ? target.href : null;
  } catch { return null; }
}
