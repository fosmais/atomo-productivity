// Pure decision logic for the authenticated shell.
// The gate is keyed by user id, not by access token: a token refresh or an
// MFA step-up for the SAME user must not unmount the authenticated screens
// (that was discarding chat drafts). Server routes still verify every
// request (bearer + AAL) fail-closed; this gate only drives the UI.

export type GateState = {
  userId: string | null;
  requiresMfa: boolean;
};

export type GateView = "loading" | "signed_out" | "mfa" | "home";

export const INITIAL_GATE: GateState = { userId: null, requiresMfa: false };

export function gateView(loading: boolean, sessionUserId: string | null, gate: GateState): GateView {
  if (loading) return "loading";
  if (!sessionUserId) return "signed_out";
  if (gate.userId !== sessionUserId) return "loading";
  return gate.requiresMfa ? "mfa" : "home";
}

export type AssuranceResult =
  | { ok: true; currentLevel: string | null; nextLevel: string | null }
  | { ok: false };

/**
 * Computes the next gate after an assurance check.
 * - First check for a user (or a different user): fail-closed on errors.
 * - Re-check for an already admitted user (token refresh): a transient
 *   failure keeps the current state instead of tearing the UI down; a
 *   successful check that now demands AAL2 always moves to the MFA screen.
 */
export function nextGate(previous: GateState, sessionUserId: string, result: AssuranceResult): GateState {
  const sameUser = previous.userId === sessionUserId;
  if (!result.ok) {
    return sameUser ? previous : { userId: sessionUserId, requiresMfa: true };
  }
  const requiresMfa = result.nextLevel === "aal2" && result.currentLevel !== "aal2";
  return { userId: sessionUserId, requiresMfa };
}
