// Post-login destinations. HOME_PATH is where a signed-in user lands by default.
export const HOME_PATH = "/journey";

// Allowlist for explicit return paths (prevents open redirects).
const buddyInvite = /^\/dupla\/[0-9a-f]{32}$/;

export function safeReturnPath(value: string | null | undefined): string | null {
  if (value === "/suporte-admin" || value === "/dashboard" || value === "/retrospectiva" || value === "/concurso") return value;
  if (value && buddyInvite.test(value)) return value;
  return null;
}
