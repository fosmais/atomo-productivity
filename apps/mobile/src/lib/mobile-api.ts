import { supabase } from "./supabase";
import { MobileApiError, classifyApiFailure, resolveApiBase } from "./api-errors";

export { MobileApiError, isMobileApiError } from "./api-errors";

export async function mobileApi<T>(
  path: string,
  options: RequestInit = {},
  expectedUserId?: string
): Promise<T> {
  const base = resolveApiBase(process.env.EXPO_PUBLIC_MYRYRA_API_URL, __DEV__);

  if (!path.startsWith("/api/")) {
    throw new MobileApiError("CONFIG", "Endpoint invalido.");
  }

  const { data, error } = await supabase.auth.getSession();
  let session = data.session;

  if (error || !session?.access_token || (expectedUserId && session.user.id !== expectedUserId)) {
    throw new MobileApiError("SESSION_UNAVAILABLE", "Sessao indisponivel.");
  }

  if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
    const previousUser = session.user.id;
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session?.access_token ||
        refreshed.data.session.user.id !== previousUser) {
      throw new MobileApiError("SESSION_UNAVAILABLE", "Nao foi possivel renovar a sessao. Entre novamente.");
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
    } catch (cause) {
      if (controller.signal.aborted) {
        throw new MobileApiError("TIMEOUT", "A MYRYRA demorou para responder. Tente novamente.");
      }
      throw new MobileApiError("NETWORK", cause instanceof Error && cause.message ? `Falha de rede: ${cause.message}` : "Falha de rede.");
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw classifyApiFailure(response.status, payload);
    }

    return payload as T;
  } finally {
    clearTimeout(timeout);
  }
}
