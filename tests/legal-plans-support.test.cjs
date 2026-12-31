const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("legal v2 pages exist and links point to them", () => {
  const privacy = read("src/content/legal/privacy-2026-12-06.ts");
  for (const s of ["art. 7º", "art. 11", "art. 18", "art. 33", "Marco Civil", "Supabase", "OpenAI", "Encarregado", "ANPD"]) assert.ok(privacy.includes(s), s);
  const terms = read("src/content/legal/terms-2026-12-06.ts");
  for (const s of ["art. 49", "sem valor monetário", "18 anos", "foro do domicílio do consumidor"]) assert.ok(terms.includes(s), s);
  assert.match(read("src/app/page.tsx"), /href="\/termos"/);
  assert.match(read("src/app/login/page.tsx"), /href="\/privacidade"/);
  const sql = read("database/legal/publish_legal_2026-12-06.sql");
  assert.match(sql, /'terms', '2026-12-06', 'https:\/\/www\.myryra\.com\/termos', '[0-9a-f]{64}'/);
  assert.match(sql, /EXECUTAR SOMENTE APÓS APROVAÇÃO/);
});

test("pricing page never offers paid checkout and keeps entitlements untouched", () => {
  const page = read("src/app/planos/page.tsx");
  assert.match(read("src/app/planos/pricing-cards.tsx"), /Em breve/);
  assert.match(page, /ainda não há contratação nem cobrança/);
  assert.doesNotMatch(page, /\/api\/billing\/checkout/);
  assert.match(read("src/lib/billing/plans.ts"), /monthlyPriceCents: 2990/);
});

test("MIKA help desk: answers first, ticket only after user confirmation, safe inserts", () => {
  const mika = read("src/app/api/support/mika/route.ts");
  const tickets = read("src/app/api/support/tickets/route.ts");
  const ui = read("src/components/mika-help-desk.tsx");
  assert.match(mika, /requireUser\(\)/);
  assert.doesNotMatch(mika, /support_tickets|\.insert\(/);           // never creates tickets itself
  assert.match(mika, /Nunca peça senha/);
  assert.match(tickets, /requireUser\(\)/);
  assert.match(tickets, /status: "open"/);
  assert.match(tickets, /MAX_TICKETS_PER_DAY/);
  assert.doesNotMatch(tickets, /createSupabaseAdmin/);
  assert.match(ui, /Abrir chamado/);
  assert.match(ui, /\/api\/support\/tickets/);
  for (const p of ["src/app/journey/page.tsx", "src/app/planos/page.tsx", "src/app/login/page.tsx"]) assert.match(read(p), /<MikaHelpDesk page=/);
});

test("fallback triage proposes a ticket for problems", () => {
  const src = read("src/lib/support/mika-knowledge.ts");
  assert.match(src, /needsTicket: true/);
});
