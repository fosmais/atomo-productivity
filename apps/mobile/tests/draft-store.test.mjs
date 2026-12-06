import { test } from "node:test";
import assert from "node:assert/strict";
import { readDraft, writeDraft, clearAllDrafts } from "../src/lib/draft-store.ts";

test("drafts are isolated per user and survive remounts", () => {
  clearAllDrafts();
  writeDraft("u1", { text: "olá", attachment: { name: "a.pdf" } });
  assert.deepEqual(readDraft("u1"), { text: "olá", attachment: { name: "a.pdf" } });
  assert.deepEqual(readDraft("u2"), { text: "", attachment: null });
});
test("empty draft is removed and sign-out clears everything", () => {
  writeDraft("u1", { text: "", attachment: null });
  assert.deepEqual(readDraft("u1"), { text: "", attachment: null });
  writeDraft("u3", { text: "x", attachment: null });
  clearAllDrafts();
  assert.equal(readDraft("u3").text, "");
});
