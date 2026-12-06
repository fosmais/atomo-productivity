// Typed mobile API errors. Pure module (no React Native imports).
// Callers must branch on `code`, never on the user-facing message text.

export type MobileApiErrorCode =
  | "MFA_REQUIRED"
  | "LEGAL_ACCEPTANCE_REQUIRED"
  | "UNAUTHENTICATED"
  | "SESSION_UNAVAILABLE"
  | "CONFIG"
  | "TIMEOUT"
  | "NETWORK"
  | "HTTP";

export class MobileApiError extends Error {
  readonly code: MobileApiErrorCode;
  readonly status?: number;
  constructor(code: MobileApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "MobileApiError";
    this.code = code;
    this.status = status;
  }
}

export function isMobileApiError(value: unknown, code?: MobileApiErrorCode): value is MobileApiError {
  return value instanceof MobileApiError && (code === undefined || value.code === code);
}

const SAFE_401_CODES = ["COOKIE_SESSION_REQUIRED", "BEARER_INVALID", "BEARER_SESSION_INVALID"];

/** Maps an HTTP failure from the MYRYRA API to a typed error, preserving existing messages. */
export function classifyApiFailure(status: number, payload: unknown): MobileApiError {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.error === "string" ? record.error : "";
  if (status === 401) {
    const diagnostic = SAFE_401_CODES.includes(code) ? code : "UNCLASSIFIED";
    return new MobileApiError(
      "UNAUTHENTICATED",
      (code === "COOKIE_SESSION_REQUIRED"
        ? "A API nao reconheceu a autenticacao mobile."
        : "Nao foi possivel autenticar a sessao. Entre novamente.") + ` (401 / ${diagnostic})`,
      status,
    );
  }
  if (status === 403 && code === "MFA_REQUIRED") {
    return new MobileApiError("MFA_REQUIRED", "Confirme seu segundo fator.", status);
  }
  if (status === 403 && code === "LEGAL_ACCEPTANCE_REQUIRED") {
    return new MobileApiError("LEGAL_ACCEPTANCE_REQUIRED", "Aceite os documentos legais vigentes para continuar.", status);
  }
  return new MobileApiError("HTTP", message || `Falha na API (${status}).`, status);
}

/**
 * Resolves the API base URL. There is intentionally NO production fallback:
 * a homologation build without EXPO_PUBLIC_MYRYRA_API_URL must fail visibly
 * instead of silently talking to www.myryra.com (handover risk 06/12).
 */
export function resolveApiBase(raw: string | undefined, isDev: boolean): string {
  const base = raw?.trim() ?? "";
  const httpsOk = /^https:\/\/[^\s/]+(\/.*)?$/i.test(base);
  const devHttpOk = isDev && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d{1,3}\.\d{1,3})(:\d+)?\/?$/i.test(base);
  if (!httpsOk && !devHttpOk) {
    throw new MobileApiError("CONFIG", "API MYRYRA nao configurada (EXPO_PUBLIC_MYRYRA_API_URL).");
  }
  return base.replace(/\/+$/, "");
}

/** Host shown in the build badge, so testers can see which backend they hit. */
export function apiHostLabel(raw: string | undefined): string {
  try {
    return raw ? new URL(raw.trim()).host : "nao configurada";
  } catch {
    return "invalida";
  }
}
