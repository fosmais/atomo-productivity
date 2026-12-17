// Unit tests for the Android auth/draft stability contract.
// Run: node --test --experimental-strip-types apps/mobile/tests/
import test from "node:test";
import assert from "node:assert/strict";
import { gateView, nextGate, INITIAL_GATE } from "../src/lib/session-gate.ts";
import { bindDraftOwner, readDraft, writeDraft, clearDraft, clearAllDrafts } from "../src/lib/draft-store.ts";
import { resolveApiBase } from "../src/lib/build-info.ts";
import { classifyApiFailure, isMfaRequired, MobileApiError } from "../src/lib/api-errors.ts";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const ok = (currentLevel: string, nextLevel: string) => ({ ok: true as const, currentLevel, nextLevel });

test("gate: signed out and first check states", () => {
  assert.equal(gateView(true, A, INITIAL_GATE), "loading");
  assert.equal(gateView(false, null, INITIAL_GATE), "signed_out");
  assert.equal(gateView(false, A, INITIAL_GATE), "loading");
});

test("gate: aal1 user with enrolled factor is blocked (MFA screen)", () => {
  const g = nextGate(INITIAL_GATE, A, ok("aal1", "aal2"));
  assert.equal(gateView(false, A, g), "mfa");
});

test("gate: aal2 user is admitted", () => {
  const g = nextGate(INITIAL_GATE, A, ok("aal2", "aal2"));
  assert.equal(gateView(false, A, g), "home");
});

test("gate: first assurance failure is fail-closed", () => {
  const g = nextGate(INITIAL_GATE, A, { ok: false });
  assert.equal(gateView(false, A, g), "mfa");
});

test("gate: token refresh for same admitted user keeps home mounted", () => {
  const admitted = nextGate(INITIAL_GATE, A, ok("aal1", "aal1"));
  // Between refresh and re-check the view must stay "home" (no unmount).
  assert.equal(gateView(false, A, admitted), "home");
  // Transient failure on re-check keeps current state.
  assert.deepEqual(nextGate(admitted, A, { ok: false }), admitted);
});

test("gate: re-check that now requires aal2 moves to MFA", () => {
  const admitted = nextGate(INITIAL_GATE, A, ok("aal1", "aal1"));
  const g = nextGate(admitted, A, ok("aal1", "aal2"));
  assert.equal(gateView(false, A, g), "mfa");
});

test("gate: user switch never inherits the previous user's admission", () => {
  const admitted = nextGate(INITIAL_GATE, A, ok("aal2", "aal2"));
  assert.equal(gateView(false, B, admitted), "loading");
  const failed = nextGate(admitted, B, { ok: false });
  assert.equal(gateView(false, B, failed), "mfa");
});

test("drafts: survive remount for same user, isolated across users, wiped on sign-out", () => {
  clearAllDrafts();
  bindDraftOwner(A);
  writeDraft(A, { text: "planejar semana", attachment: { uri: "file:///a.pdf", name: "a.pdf" } });
  assert.equal(readDraft(A).text, "planejar semana");
  assert.equal(readDraft(A).attachment?.name, "a.pdf");
  // Writes for a user that is not the bound owner are ignored.
  writeDraft(B, { text: "intruso" });
  assert.equal(readDraft(B).text, "");
  // Switching user clears A's draft.
  bindDraftOwner(B);
  assert.equal(readDraft(A).text, "");
  writeDraft(B, { text: "b" });
  clearDraft(B);
  assert.equal(readDraft(B).text, "");
  writeDraft(B, { voiceUri: "file:///v.m4a" });
  clearAllDrafts();
  assert.equal(readDraft(B).voiceUri, null);
});

test("api base: HML never falls back to or targets production", () => {
  assert.equal(resolveApiBase(undefined, "homologation", false), null);
  assert.equal(resolveApiBase("https://www.myryra.com", "homologation", false), null);
  assert.equal(resolveApiBase("https://www.myryra.com/", "development", false), null);
  assert.equal(resolveApiBase("https://hml.example.com/", "homologation", false), "https://hml.example.com");
  assert.equal(resolveApiBase(undefined, "production", false), "https://www.myryra.com");
  assert.equal(resolveApiBase("http://hml.example.com", "homologation", false), null);
  assert.equal(resolveApiBase("http://10.0.2.2:3100", "development", true), "http://10.0.2.2:3100");
  assert.equal(resolveApiBase("http://10.0.2.2:3100", "development", false), null);
});

test("api errors: typed classification of auth failures", () => {
  const mfa = classifyApiFailure(403, { code: "MFA_REQUIRED", error: "x" });
  assert.ok(mfa instanceof MobileApiError);
  assert.equal(mfa.code, "MFA_REQUIRED");
  assert.ok(isMfaRequired(mfa));
  assert.ok(!isMfaRequired(new Error("Confirme seu segundo fator.")));
  assert.equal(classifyApiFailure(403, { code: "LEGAL_ACCEPTANCE_REQUIRED" }).code, "LEGAL_ACCEPTANCE_REQUIRED");
  assert.equal(classifyApiFailure(401, { code: "BEARER_SESSION_INVALID" }).code, "BEARER_SESSION_INVALID");
  assert.equal(classifyApiFailure(401, null).code, "UNAUTHENTICATED");
  assert.equal(classifyApiFailure(503, { code: "AUTH_VERIFICATION_UNAVAILABLE" }).code, "AUTH_VERIFICATION_UNAVAILABLE");
  const generic = classifyApiFailure(500, { error: "Falha" });
  assert.equal(generic.code, "HTTP_ERROR");
  assert.equal(generic.message, "Falha");
});
