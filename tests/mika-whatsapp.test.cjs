const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("WhatsApp webhook is signed, idempotent, capped and never trusts the sender", () => {
  const hook = read("src/app/api/whatsapp/webhook/route.ts") + read("src/lib/mika-chat/core.ts");
  assert.ok(hook.includes('validSignature(raw, request.headers.get("x-hub-signature-256")'));
  assert.ok(hook.includes("myryra_whatsapp_messages") && hook.includes("if (dup) return;"));
  assert.ok(hook.includes("DAILY_CAP"));
  assert.ok(hook.includes("Nunca diga que reservou"));
  const cloud = read("src/lib/whatsapp/cloud.ts");
  assert.ok(cloud.includes("timingSafeEqual"));
  assert.ok(cloud.includes("https://graph.facebook.com/"));
  const link = read("src/app/api/whatsapp/link/route.ts");
  assert.ok(link.includes("randomInt") && link.includes("15 * 60_000"));
  const sql = read("supabase/migrations/20261207230000_whatsapp.sql");
  assert.ok(sql.includes("enable row level security"));
  assert.ok(sql.includes("revoke all on public.myryra_whatsapp_link_codes from anon, authenticated"));
});

test("WhatsApp audio, photo and mission proof (1, 2 e 3)", () => {
  const hook = read("src/app/api/whatsapp/webhook/route.ts") + read("src/lib/mika-chat/core.ts");
  assert.ok(hook.includes('m.kind === "audio"') && hook.includes('model: "whisper-1"'));
  assert.ok(hook.includes("async function fromImage") && hook.includes('type: "input_image"'));
  assert.ok(hook.includes("async function missionProof") && hook.includes("EDUCATIONAL_MISSION.test(mission.title"));
  assert.ok(hook.includes('.eq("status", mission.status as string)'));
  const cloud = read("src/lib/whatsapp/cloud.ts");
  assert.ok(cloud.includes("MEDIA_HOSTS") && cloud.includes("8_000_000"));
  assert.ok(read("src/app/api/journeys/[journeyId]/missions/[missionId]/route.ts").includes("EDUCATIONAL_MISSION"));
});
