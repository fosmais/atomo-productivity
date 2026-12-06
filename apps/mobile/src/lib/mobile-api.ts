import { supabase } from "./supabase";

export async function mobileApi<T>(
  path: string,
  options: RequestInit = {},
  expectedUserId?: string
): Promise<T> {
  const base =
    process.env.EXPO_PUBLIC_MYRYRA_API_URL?.trim() ||
    "https://www.myryra.com";

  if (!base || (!/^https:\/\//i.test(base) && !(__DEV__ && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\/?$/i.test(base)))) {
    throw new Error("API MYRYRA nao configurada.");
  }

  if (!path.startsWith("/api/")) {
    throw new Error("Endpoint invalido.");
  }

  const { data, error } = await supabase.auth.getSession();
  let session = data.session;

  if (error || !session?.access_token || (expectedUserId && session.user.id !== expectedUserId)) {
    throw new Error("Sessao indisponivel.");
  }

  if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
    const previousUser = session.user.id;
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session?.access_token ||
        refreshed.data.session.user.id !== previousUser) {
      throw new Error("Nao foi possivel renovar a sessao. Entre novamente.");
    }
    session = refreshed.data.session;
  }

  const token = session.access_token;

  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");

  if (typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(
      `${base.replace(/\/+$/, "")}${path}`,
      {
        ...options,
        headers,
        signal: controller.signal
      }
    );

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const code = typeof payload?.code === "string" ? payload.code : "";
      const message = typeof payload?.error === "string" ? payload.error : "";
      if (response.status === 401) {
        const diagnostic = ["COOKIE_SESSION_REQUIRED", "BEARER_INVALID", "BEARER_SESSION_INVALID"].includes(code)
          ? code : "UNCLASSIFIED";
        throw new Error((code === "COOKIE_SESSION_REQUIRED"
          ? "A API nao reconheceu a autenticacao mobile."
          : "Nao foi possivel autenticar a sessao. Entre novamente.") + ` (401 / ${diagnostic})`);
      }
      if (response.status === 403 && code === "MFA_REQUIRED") {
        throw new Error("Confirme seu segundo fator.");
      }
      if (response.status === 403 && code === "LEGAL_ACCEPTANCE_REQUIRED") {
        throw new Error("Aceite os documentos legais vigentes para continuar.");
      }
      throw new Error(message || `Falha na API (${response.status}).`);
    }

    return payload as T;
  } finally {
    clearTimeout(timeout);
  }
}
