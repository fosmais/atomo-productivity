const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("MIKA Companheira: safety runs first and wins over quota, plan and memory", () => {
  const route = read("src/app/api/mika/companion/route.ts");
  const safety = route.indexOf("phraseRisk(text)"), quota = route.indexOf("checkConciergeRateLimit");
  assert.ok(safety > 0 && quota > safety, "safety check must come before the quota");
  assert.ok(route.includes('model: "omni-moderation-latest"'));
  assert.ok(route.includes("return json({ reply, safety: true })"));
  assert.ok(route.includes("[companion-safety]") && route.includes("count only, never the text"));
  assert.ok(route.includes("if (out.remember && !replyRisk)"));
  const s = read("src/lib/companion/safety.ts");
  for (const n of ["188", "cvv.org.br", "192", "190", "180", "Disque 100"]) assert.ok(s.includes(n), n);
});

test("MIKA Companheira: consent 18+, pilot gate, persona limits, visible memory and wipe", () => {
  const route = read("src/app/api/mika/companion/route.ts");
  assert.ok(route.includes('code: "CONSENT_REQUIRED"') && route.includes("maiores de 18 anos"));
  const persona = read("src/lib/companion/persona.ts");
  assert.ok(persona.includes("COMPANION_PILOT_EMAILS") && persona.includes('process.env.COMPANION_MODE === "on"'));
  assert.ok(persona.includes("Nunca: romance") && persona.includes("inteligência artificial"));
  const chat = read("src/components/companion-chat.tsx");
  assert.ok(chat.includes("Tenho 18 anos ou mais") && chat.includes("Apagar tudo") && chat.includes('href: "tel:188"'));
  const sql = read("supabase/migrations/20261208050000_mika_companion.sql");
  assert.ok(sql.includes("interval '30 days'") && sql.includes("enable row level security") && sql.includes("revoke update on public.myryra_companion_messages from authenticated"));
  assert.ok(read("src/components/mika-help-desk.tsx").includes("💬 Conversar"));
});
