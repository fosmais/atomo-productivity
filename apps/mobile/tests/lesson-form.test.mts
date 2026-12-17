import test from "node:test";
import assert from "node:assert/strict";
import { validateLessonDraft } from "../src/lib/lesson-form.ts";

test("lesson form: normalizes and accepts the backend contract", () => {
  const r = validateLessonDraft({ topic: "  frações   básicas ", level: "iniciante", durationMinutes: 30 });
  assert.deepEqual(r, { ok: true, payload: { topic: "frações básicas", level: "iniciante", durationMinutes: 30 } });
});

test("lesson form: rejects empty, oversized and off-contract values", () => {
  assert.equal(validateLessonDraft({ topic: "   ", level: "iniciante", durationMinutes: 30 }).ok, false);
  assert.equal(validateLessonDraft({ topic: "x".repeat(121), level: "iniciante", durationMinutes: 30 }).ok, false);
  assert.equal(validateLessonDraft({ topic: "ok", level: "expert" as never, durationMinutes: 30 }).ok, false);
  assert.equal(validateLessonDraft({ topic: "ok", level: "avançado", durationMinutes: 25 as never }).ok, false);
});
