import { test } from "node:test";
import assert from "node:assert/strict";
import { nativeAccessAllowed, decideMfaMode, gateView, applyAssurance } from "../src/lib/auth-gate.ts";

test("aal1 is blocked even for users without an enrolled factor (matches server fail-closed policy)", () => {
  assert.equal(nativeAccessAllowed({ currentLevel: "aal1", error: false }), false);
});
test("aal2 is allowed", () => {
  assert.equal(nativeAccessAllowed({ currentLevel: "aal2", error: false }), true);
});
test("assurance error fails closed", () => {
  assert.equal(nativeAccessAllowed({ currentLevel: "aal2", error: true }), false);
  assert.equal(nativeAccessAllowed({ currentLevel: null, error: false }), false);
});
test("verified TOTP -> verify; none -> enroll and clean only unverified factors", () => {
  assert.deepEqual(decideMfaMode([{ id: "a", status: "unverified" }, { id: "b", status: "verified" }]), { kind: "verify", factorId: "b" });
  assert.deepEqual(decideMfaMode([{ id: "a", status: "unverified" }]), { kind: "enroll", staleUnverifiedFactorIds: ["a"] });
  assert.deepEqual(decideMfaMode([]), { kind: "enroll", staleUnverifiedFactorIds: [] });
});
test("token refresh for a verified user keeps home mounted (draft preserved)", () => {
  const state = { verifiedUserId: "u1" };
  assert.equal(gateView("u1", state), "home");
  const after = applyAssurance("u1", "u1", { currentLevel: "aal2", error: false }, state);
  assert.equal(gateView("u1", after), "home");
});
test("transient assurance error on background re-check keeps verified user; explicit aal1 revokes", () => {
  const state = { verifiedUserId: "u1" };
  assert.deepEqual(applyAssurance("u1", "u1", { currentLevel: null, error: true }, state), state);
  assert.equal(gateView("u1", applyAssurance("u1", "u1", { currentLevel: "aal1", error: false }, state)), "checking");
});
test("transient error for a not-yet-verified user does not grant access", () => {
  const s = applyAssurance("u1", "u1", { currentLevel: null, error: true }, { verifiedUserId: null });
  assert.equal(gateView("u1", s), "checking");
});
test("switching user never inherits verification", () => {
  assert.equal(gateView("u2", { verifiedUserId: "u1" }), "checking");
});
test("stale result for a previous user is ignored", () => {
  const state = { verifiedUserId: null };
  assert.equal(applyAssurance("u2", "u1", { currentLevel: "aal2", error: false }, state), state);
});
test("signed out", () => {
  assert.equal(gateView(null, { verifiedUserId: "u1" }), "signed-out");
});
