const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Organização compartilhada ("Casa"): tarefas da casa e da família com responsável e acompanhamento.
// The full SQL behaviour is exercised by scripts/test-household-sql.mjs (Postgres local, 26 cenários).

test("banco: RLS em todas as tabelas, leitura só de membros, escrita só por funções", () => {
  const sql = read("supabase/migrations/20261221090000_household.sql");
  for (const t of ["myryra_households", "myryra_household_members", "myryra_household_invites", "myryra_household_tasks", "myryra_household_task_log"])
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
  assert.match(sql, /revoke all on public\.myryra_households, public\.myryra_household_members, public\.myryra_household_invites,\n  public\.myryra_household_tasks, public\.myryra_household_task_log from anon, authenticated;/);
  assert.match(sql, /grant select on public\.myryra_households, public\.myryra_household_members, public\.myryra_household_tasks, public\.myryra_household_task_log to authenticated;/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)/);
  assert.match(sql, />= 3 then raise exception 'House limit reached'/);
  assert.match(sql, />= 8 then raise exception 'Member limit reached'/);
  assert.match(sql, /expires_at timestamptz not null default now\(\) \+ interval '7 days'/);
  assert.match(sql, /v_base := greatest\(coalesce\(v_t\.due_on, p_today\), p_today\);/);
  assert.match(sql, /raise exception 'Owner must be the last to leave'/);
});

test("API: login + MFA em todas as rotas; convite só com token de 32 hex; volta ao convite depois do login", () => {
  const files = ["src/app/api/household/route.ts", "src/app/api/household/[houseId]/invite/route.ts", "src/app/api/household/[houseId]/members/[userId]/route.ts",
    "src/app/api/household/[houseId]/tasks/route.ts", "src/app/api/household/tasks/[taskId]/route.ts", "src/app/api/household/tasks/[taskId]/done/route.ts", "src/app/api/household/invite/[token]/route.ts"];
  for (const f of files) assert.match(read(f), /await requireUser\(\)/, f);
  assert.match(read("src/app/api/household/invite/[token]/route.ts"), /const tokenPattern = \/\^\[0-9a-f\]\{32\}\$\/;/);
  assert.match(read("src/lib/auth/safe-return.ts"), /const houseInvite = \/\^\\\/casa\\\/convite\\\/\[0-9a-f\]\{32\}\$\/;/);
  assert.match(read("src/lib/auth/safe-return.ts"), /value === "\/casa" \|\| value === "\/planos"/);
});

test("tela: abas Tarefas/Pessoas/Histórico, filtros, convite por link e WhatsApp; atalhos na Você e no Organiza", () => {
  const ui = read("src/app/casa/house-app.tsx");
  for (const s of ['id: "tarefas"', 'id: "pessoas"', 'id: "historico"', '"Sem responsável"', "Criar link de convite", "wa.me/?text="]) assert.ok(ui.includes(s), s);
  assert.match(ui, /!\(house\.isOwner && house\.members\.length > 1\)/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /\{ label: "Casa", href: "\/casa", icon: "🏠" \}/);
  assert.match(read("src/app/dashboard/organiza-home.tsx"), /\{ label: "Casa", icon: "🏠", go: \(\) => router\.push\("\/casa"\) \}/);
});
