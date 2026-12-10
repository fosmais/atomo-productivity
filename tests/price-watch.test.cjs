const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const { priceSummary, flightsUrl } = require("../src/lib/travel/price-watch.ts");

test("preço-alvo: último, menor, tendência e meta", () => {
  const s = priceSummary(350000, [{ price_cents: 410000, seen_at: "2026-12-01T12:00:00Z" }, { price_cents: 340000, seen_at: "2026-12-08T12:00:00Z" }]);
  assert.deepEqual([s.last, s.lowest, s.trend, s.belowTarget, s.gap], [340000, 340000, "down", true, -10000]);
  assert.equal(priceSummary(1, []).last, null);
  assert.match(flightsUrl("São Paulo", "Lisboa", "2027-10"), /^https:\/\/www\.google\.com\/travel\/flights\?hl=pt-BR&curr=BRL&q=Voos%20de%20S%C3%A3o%20Paulo%20para%20Lisboa%20em%20outubro/);
});

test("preço-alvo: RLS dono-only, sem busca automática, lembrete semanal", () => {
  const sql = read("supabase/migrations/20261210130000_price_watches.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /w\.owner_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /revoke all on public\.myryra_price_watches, public\.myryra_price_checks from anon/);
  const d = read("src/app/api/push/dispatch/route.ts");
  assert.match(d, /localNow\.getUTCDay\(\) === 3 && localNow\.getUTCHours\(\) === 12/);
  assert.match(d, /kind: "price_check", ref: `\$\{w\.id\}:\$\{week\}`/);
  assert.match(read("src/app/resolve/price-watch.tsx"), /não busca preços sozinha/);
});
