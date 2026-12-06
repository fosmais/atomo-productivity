// Allowlist for post-login return paths (prevents open redirects).
const buddyInvite = /^\/dupla\/[0-9a-f]{32}$/;

export function safeReturnPath(value: string | null | undefined): string | null {
  if (value === "/suporte-admin") return value;
  if (value && buddyInvite.test(value)) return value;
  return null;
}
