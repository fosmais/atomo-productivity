// Post-login destinations. HOME_PATH is where a signed-in user lands by default.
export const HOME_PATH = "/hoje";

// Allowlist for explicit return paths (prevents open redirects).
const buddyInvite = /^\/dupla\/[0-9a-f]{32}$/;
// Casa compartilhada: an invite link brings the person back to it after signing in.
const houseInvite = /^\/casa\/convite\/[0-9a-f]{32}$/;
// "Sonhos do Brasil" landing pages send new people straight to the ready journey.
const dreamStart = /^\/journey\?dream=[a-z0-9-]{3,40}$/;

// A reminder opened while signed out.
const step = /^\/passo\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function safeReturnPath(value: string | null | undefined): string | null {
  if (value === "/suporte-admin" || value === "/dashboard" || value === "/retrospectiva" || value === "/concurso" || value === "/convidar" || value === "/excluir-conta" ||
      value === "/hoje" || value === "/journey" || value === "/resolve" || value === "/mika-professora" || value === "/meus-gostos" || value === "/dono" || value === "/rotinas" || value === "/ideias" || value === "/casa" || value === "/planos" || value === "/juntos" || value === "/combinado") return value;
  if (value && buddyInvite.test(value)) return value;
  if (value && houseInvite.test(value)) return value;
  if (value && dreamStart.test(value)) return value;
  if (value && step.test(value)) return value;
  return null;
}
