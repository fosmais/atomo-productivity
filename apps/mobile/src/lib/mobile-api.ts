import { supabase } from "./supabase";
import { resolveApiBase } from "./build-info";
import { MobileApiError, classifyApiFailure } from "./api-errors";

export { MobileApiError, isMfaRequired, classifyApiFailure } from "./api-errors";
export type { MobileApiErrorCode } from "./api-errors";

export async function mobileApi<T>(
  path: string,
  options: RequestInit = {},
  expectedUserId?: string
): Promise<T> {
  const base = resolveApiBase();
  if (!base) {
    throw new MobileApiError("API_NOT_CONFIGURED", "API MYRYRA não configurada para este ambiente.");
  }

  if (!path.startsWith("/api/")) {
    throw new MobileApiError("INVALID_ENDPOINT", "Endpoint inválido.");
  }

  const { data, error } = await supabase.auth.getSession();
  let session = data.session;

  if (error || !session?.access_token || (expectedUserId && session.user.id !== expectedUserId)) {
    throw new MobileApiError("SESSION_UNAVAILABLE", "Sessão indisponível.");
  }

  if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
    const previousUser = session.user.id;
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session?.access_token ||
        refreshed.data.session.user.id !== previousUser) {
      throw new MobileApiError("SESSION_REFRESH_FAILED", "Não foi possível renovar a sessão. Entre novamente.");
    }
    session = refreshed.data.session;
  }

  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  headers.set("Accept", "application/json");
  if (typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    let response: Response;
    try {
      response = await fetch(`${base}${path}`, { ...options, headers, signal: controller.signal });
    } catch {
      if (controller.signal.aborted) {
        throw new MobileApiError("TIMEOUT", "A MYRYRA demorou para responder. Seu conteúdo foi mantido; tente novamente.");
      }
      throw new MobileApiError("NETWORK", "Sem conexão com a MYRYRA. Seu conteúdo foi mantido; tente novamente.");
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) throw classifyApiFailure(response.status, payload);
    return payload as T;
  } finally {
    clearTimeout(timeout);
  }
}
