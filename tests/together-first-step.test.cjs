const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// "Primeiro passo juntos". SQL behaviour: scripts/test-together-sql.mjs (Postgres local, 19 cenários).

test("convite segue o texto do dono e nunca leva o desabafo original", () => {
  const r = read("src/lib/together/rules.ts");
  assert.match(r, /Você topa acompanhar meu primeiro passo\?/);
  assert.match(r, /Nesta semana, vou \$\{step\}\. Só preciso que você me pergunte no \$\{weekdayPt\(p\.dueOn\)\} como foi\. 💜/);
  assert.match(r, /export const CELEBRATION = "Eu comecei\. E você fez parte disso\.";/);
  const inviteFn = r.slice(r.indexOf("export function inviteText"), r.indexOf("export const goalOf"));
  assert.doesNotMatch(inviteFn, /\bwish\b/);
  const pub = read("src/app/api/junto/[token]/route.ts");
  assert.doesNotMatch(pub.slice(pub.indexOf(".select("), pub.indexOf(".eq(\"token\"")), /\bwish\b/);
  assert.match(pub, /goal: s\.share_goal \? s\.goal : null, dueOn: s\.share_date \? s\.due_on : null/);
});

test("link público: sem conta, só pelo servidor, sem links nas mensagens e com limites no banco", () => {
  const pub = read("src/app/api/junto/[token]/route.ts");
  assert.match(pub, /const tokenPattern = \/\^\[0-9a-f\]\{32\}\$\/;/);
  assert.match(pub, /createSupabaseAdmin\(\)\.rpc\("myryra_together_reply"/);
  assert.match(pub, /hasLink\(text\)/);
  assert.match(pub, /"X-Robots-Tag": "noindex"/);
  const sql = read("supabase/migrations/20261221120000_together_first_step.sql");
  assert.match(sql, /grant execute on function public\.myryra_together_reply\(text, text, text, text, timestamptz\) to service_role;/);
  assert.match(sql, /revoke execute on function public\.myryra_together_reply\(text, text, text, text, timestamptz\) from public, anon, authenticated;/);
  assert.match(sql, />= 30\n\s+or \(select count\(\*\) from public\.myryra_together_replies r where r\.step_id = v_step\.id and r\.created_at > now\(\) - interval '1 minute'\) >= 5/);
  assert.match(sql, /expires_at timestamptz not null default now\(\) \+ interval '30 days'/);
  assert.match(read("src/lib/together/rules.ts"), /export function hasLink\(text: string\): boolean/);
});

test("MIKA: segurança antes da IA, cota diária, passo que cabe na semana", () => {
  const s = read("src/app/api/together/suggest/route.ts");
  assert.ok(s.indexOf("phraseRisk(wish)") < s.indexOf("checkConciergeRateLimit(auth"));
  assert.ok(s.indexOf("checkConciergeRateLimit(auth") < s.indexOf("new OpenAI"));
  assert.match(s, /caiba nesta semana/);
  assert.match(s, /store: false/);
});

test("telas e atalhos: /juntos (login) e /junto/<token> (público); dono é avisado na hora", () => {
  assert.match(read("src/app/juntos/page.tsx"), /redirect\("\/login\?next=%2Fjuntos"\)/);
  assert.match(read("src/app/junto/[token]/junto-client.tsx"), /Topo acompanhar/);
  assert.match(read("src/app/junto/[token]/junto-client.tsx"), /BEGIN:VCALENDAR/);
  assert.match(read("src/app/api/junto/[token]/route.ts"), /await pushToPerson\(String\(s\.owner_id\)/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /\{ label: "Juntos", href: "\/juntos", icon: "💜" \}/);
  assert.match(read("src/lib/auth/safe-return.ts"), /value === "\/juntos"/);
});
