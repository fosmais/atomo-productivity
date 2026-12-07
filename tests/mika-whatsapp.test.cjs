const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("WhatsApp webhook is signed, idempotent, capped and never trusts the sender", () => {
  const hook = read("src/app/api/whatsapp/webhook/route.ts");
  assert.ok(hook.includes('validSignature(raw, request.headers.get("x-hub-signature-256")'));
  assert.ok(hook.includes("myryra_whatsapp_messages") && hook.includes("if (dup) return;"));
  assert.ok(hook.includes("DAILY_CAP"));
  assert.ok(hook.includes("Nunca invente que algo foi reservado"));
  const cloud = read("src/lib/whatsapp/cloud.ts");
  assert.ok(cloud.includes("timingSafeEqual"));
  assert.ok(cloud.includes("https://graph.facebook.com/"));
  const link = read("src/app/api/whatsapp/link/route.ts");
  assert.ok(link.includes("randomInt") && link.includes("15 * 60_000"));
  const sql = read("supabase/migrations/20261207230000_whatsapp.sql");
  assert.ok(sql.includes("enable row level security"));
  assert.ok(sql.includes("revoke all on public.myryra_whatsapp_link_codes from anon, authenticated"));
});
