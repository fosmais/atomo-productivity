import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyApiFailure, isMobileApiError, resolveApiBase, apiHostLabel, MobileApiError } from "../src/lib/api-errors.ts";

test("403 MFA_REQUIRED becomes a typed error with the legacy message", () => {
  const e = classifyApiFailure(403, { code: "MFA_REQUIRED", error: "Segundo fator obrigatório." });
  assert.ok(isMobileApiError(e, "MFA_REQUIRED"));
  assert.equal(e.message, "Confirme seu segundo fator.");
  assert.equal(e.status, 403);
});
test("403 LEGAL_ACCEPTANCE_REQUIRED is typed", () => {
  assert.ok(isMobileApiError(classifyApiFailure(403, { code: "LEGAL_ACCEPTANCE_REQUIRED" }), "LEGAL_ACCEPTANCE_REQUIRED"));
});
test("401 keeps only allow-listed diagnostic codes", () => {
  assert.match(classifyApiFailure(401, { code: "BEARER_INVALID" }).message, /401 \/ BEARER_INVALID/);
  assert.match(classifyApiFailure(401, { code: "secret-leak" }).message, /401 \/ UNCLASSIFIED/);
  assert.equal(classifyApiFailure(401, null).code, "UNAUTHENTICATED");
});
test("other failures keep server message or status", () => {
  assert.equal(classifyApiFailure(400, { error: "Jornada inválida." }).message, "Jornada inválida.");
  assert.equal(classifyApiFailure(500, "x").message, "Falha na API (500).");
  assert.ok(!isMobileApiError(classifyApiFailure(403, { code: "OTHER" }), "MFA_REQUIRED"));
});
test("no production fallback when API URL is missing", () => {
  assert.throws(() => resolveApiBase(undefined, false), e => e instanceof MobileApiError && e.code === "CONFIG");
  assert.throws(() => resolveApiBase("", true), e => e instanceof MobileApiError && e.code === "CONFIG");
});
test("https accepted and trailing slash removed; plain http only for local hosts in dev", () => {
  assert.equal(resolveApiBase(" https://hml.example.com/ ", false), "https://hml.example.com");
  assert.equal(resolveApiBase("http://192.168.0.10:3100", true), "http://192.168.0.10:3100");
  assert.throws(() => resolveApiBase("http://192.168.0.10:3100", false));
  assert.throws(() => resolveApiBase("http://evil.example.com", true));
});
test("host label for build badge", () => {
  assert.equal(apiHostLabel("https://hml.example.com/x"), "hml.example.com");
  assert.equal(apiHostLabel(undefined), "nao configurada");
  assert.equal(apiHostLabel("::"), "invalida");
});
