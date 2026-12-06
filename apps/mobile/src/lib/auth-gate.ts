// Pure authentication gate logic for the native app.
// No React Native imports: covered by tests/auth-gate.test.ts with node:test.
//
// Server contract (src/lib/supabase/request-client.ts, authenticateRequest):
// native bearer requests are fail-closed and require the JWT claim aal === "aal2"
// for EVERY user, including users without an enrolled factor. The client must
// therefore require AAL2 before showing authenticated screens; otherwise the UI
// renders but every API call returns 403 MFA_REQUIRED (observed 05/12 in chat).

export type AssuranceLevel = "aal1" | "aal2" | string | null | undefined;

export type AssuranceResult = {
  currentLevel: AssuranceLevel;
  error: boolean;
};

/** Native access is allowed only for a verified AAL2 session. Fail closed on error. */
export function nativeAccessAllowed(result: AssuranceResult): boolean {
  return !result.error && result.currentLevel === "aal2";
}

export type TotpFactor = { id: string; status: string };

export type MfaMode =
  | { kind: "verify"; factorId: string }
  | { kind: "enroll"; staleUnverifiedFactorIds: string[] };

/** Chooses between challenging an existing verified TOTP factor or enrolling a new one. */
export function decideMfaMode(factors: TotpFactor[]): MfaMode {
  const verified = factors.find(factor => factor.status === "verified");
  if (verified) return { kind: "verify", factorId: verified.id };
  return {
    kind: "enroll",
    staleUnverifiedFactorIds: factors.filter(factor => factor.status !== "verified").map(factor => factor.id),
  };
}

export type GateState = {
  /** User whose session reached AAL2 on this device since the last sign-out. */
  verifiedUserId: string | null;
};

export type GateView = "signed-out" | "checking" | "home";

/**
 * Decides what to render for the current session.
 * A token refresh for an already verified user keeps the authenticated screen
 * mounted (so drafts and attachments survive); a different user always goes
 * back through the blocking check, which isolates state between accounts.
 */
export function gateView(sessionUserId: string | null, state: GateState): GateView {
  if (!sessionUserId) return "signed-out";
  return state.verifiedUserId === sessionUserId ? "home" : "checking";
}

/** Reduces an assurance check result into the next gate state. */
export function applyAssurance(
  sessionUserId: string | null,
  checkedUserId: string,
  result: AssuranceResult,
  state: GateState,
): GateState {
  // Ignore results for a session that is no longer current.
  if (sessionUserId !== checkedUserId) return state;
  if (nativeAccessAllowed(result)) return { verifiedUserId: checkedUserId };
  // Background re-check of an already verified user that failed to read
  // assurance (transient error): keep the screen. This is not a bypass: the
  // server still rejects any bearer token whose verified claim is not aal2.
  // An explicit non-aal2 level always revokes.
  if (result.error && state.verifiedUserId === checkedUserId) return state;
  return { verifiedUserId: null };
}
