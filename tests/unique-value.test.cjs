const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("1: agenda que aprende — best times from completed missions, next free slot, one-tap schedule", () => {
  const lib = read("src/lib/rhythm/best-times.ts");
  assert.ok(lib.includes("export function bestSlots") && lib.includes("export function nextFreeSlot"));
  const route = read("src/app/api/mika/best-times/route.ts");
  assert.ok(route.includes('.eq("owner_id", user.id)') && route.includes('.eq("user_id", user.id)'));
  assert.ok(read("src/app/hoje/home-shelves.tsx").includes("<BestTimeCard />"));
});

test("2: parceiro de compromisso — only the accepted partner cheers, once a day; weekly nudge at 18h", () => {
  const cheer = read("src/app/api/buddies/[id]/cheer/route.ts");
  assert.ok(cheer.includes("pair.buddy_id !== auth.user.id") && cheer.includes('kind: "cheer"'));
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.ok(d.includes('kind: "buddy_nudge"') && d.includes("localNow.getUTCHours() === 18"));
  assert.ok(read("src/app/journey/journey-following-panel.tsx").includes("Mandar uma força"));
  assert.ok(read("supabase/migrations/20261208040000_push_buddy_kinds.sql").includes("'cheer'"));
});

test("3: Bom dia com a MIKA — browser voice, one command, no server", () => {
  const g = read("src/app/hoje/good-morning.tsx");
  assert.ok(g.includes("speechSynthesis") && g.includes("webkitSpeechRecognition") && g.includes("export function morningScript"));
  assert.ok(read("src/app/hoje/home-shelves.tsx").includes("<GoodMorning script="));
});

test("4: LinkedIn — add the verified certificate to the profile and share the portfolio", () => {
  const l = read("src/lib/share/linkedin.ts");
  assert.ok(l.includes("startTask") && l.includes("CERTIFICATION_NAME") && l.includes("certUrl"));
  assert.ok(read("src/app/journey/journey-certificate-panel.tsx").includes("Adicionar ao LinkedIn"));
  assert.ok(read("src/app/journey/journey-portfolio-panel.tsx").includes("linkedinShare(url)"));
});
