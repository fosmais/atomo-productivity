const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("#58: sem DELETE físico de jornada; lixeira com restauração", () => {
  const sql = read("supabase/migrations/20261213150000_journeys_no_physical_delete.sql");
  assert.match(sql, /drop policy if exists journeys_delete_owner on public\.myryra_journeys/);
  assert.match(sql, /revoke delete on public\.myryra_journeys from anon, authenticated/);
  const route = read("src/app/api/journeys/[journeyId]/route.ts");
  assert.match(route, /data\.restore === true/);
  assert.match(route, /restoring \? \["archived"\]/);
  assert.doesNotMatch(route, /\.delete\(\)/);
  assert.match(read("src/app/journey/journey-trash.tsx"), /Lixeira de jornadas/);
  assert.match(read("src/app/journey/journey-trail.tsx"), /Mover esta meta para a lixeira/);
});
