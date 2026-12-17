// Typed API failures for the native app (no React Native imports: unit-testable in Node).

export type MobileApiErrorCode =
  | "API_NOT_CONFIGURED"
  | "INVALID_ENDPOINT"
  | "SESSION_UNAVAILABLE"
  | "SESSION_REFRESH_FAILED"
  | "COOKIE_SESSION_REQUIRED"
  | "BEARER_INVALID"
  | "BEARER_SESSION_INVALID"
  | "UNAUTHENTICATED"
  | "MFA_REQUIRED"
  | "LEGAL_ACCEPTANCE_REQUIRED"
  | "AUTH_VERIFICATION_UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK"
  | "HTTP_ERROR";

/** Typed error so screens never depend on comparing user-facing text. */
export class MobileApiError extends Error {
  readonly code: MobileApiErrorCode;
  readonly status: number | null;
  constructor(code: MobileApiErrorCode, message: string, status: number | null = null) {
    super(message);
    this.name = "MobileApiError";
    this.code = code;
    this.status = status;
  }
}

export function isMfaRequired(error: unknown): boolean {
  return error instanceof MobileApiError && error.code === "MFA_REQUIRED";
}

export function classifyApiFailure(status: number, payload: unknown): MobileApiError {
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.error === "string" ? record.error : "";
  if (status === 401) {
    const known = (["COOKIE_SESSION_REQUIRED", "BEARER_INVALID", "BEARER_SESSION_INVALID"] as const)
      .find(item => item === code);
    return new MobileApiError(
      known ?? "UNAUTHENTICATED",
      (known === "COOKIE_SESSION_REQUIRED"
        ? "A API não reconheceu a autenticação mobile."
        : "Não foi possível autenticar a sessão. Entre novamente.") + ` (401 / ${known ?? "UNCLASSIFIED"})`,
      status
    );
  }
  if (status === 403 && code === "MFA_REQUIRED") {
    return new MobileApiError("MFA_REQUIRED", "Confirme seu segundo fator.", status);
  }
  if (status === 403 && code === "LEGAL_ACCEPTANCE_REQUIRED") {
    return new MobileApiError("LEGAL_ACCEPTANCE_REQUIRED", "Aceite os documentos legais vigentes para continuar.", status);
  }
  if (status === 503 && code === "AUTH_VERIFICATION_UNAVAILABLE") {
    return new MobileApiError("AUTH_VERIFICATION_UNAVAILABLE", "Verificação de sessão indisponível. Tente novamente em instantes.", status);
  }
  return new MobileApiError("HTTP_ERROR", message || `Falha na API (${status}).`, status);
}
