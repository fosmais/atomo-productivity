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

test("tarefa da casa: descrição e lista de itens que todos marcam", () => {
  const ts = require("typescript");
  const mod = { exports: {} };
  new Function("module", "exports", ts.transpileModule(read("src/lib/household/rules.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports);
  const { splitItems, detailsOf, itemsOf } = mod.exports;
  assert.deepEqual(splitItems("Arroz\n- Leite\n\n3. Pão\n[ ] Café"), ["Arroz", "Leite", "Pão", "Café"]);
  assert.deepEqual(splitItems("arroz, leite, 1,5 kg de carne"), ["arroz", "leite", "1,5 kg de carne"]);
  assert.deepEqual(splitItems("2 leites, integral\nPão"), ["2 leites, integral", "Pão"]);
  assert.deepEqual(splitItems(" , \n"), []);
  assert.equal(itemsOf(Array(150).fill("x")).length, 100);
  assert.equal(detailsOf(" linha 1\r\nlinha 2 "), "linha 1\nlinha 2");
  assert.equal(detailsOf("  "), null);
  const sql = read("supabase/migrations/20261222230000_household_task_items.sql");
  assert.match(sql, /alter table public\.myryra_household_task_items enable row level security/);
  assert.match(sql, /revoke all on public\.myryra_household_task_items from anon, authenticated;/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)/);
  for (const f of ["src/app/api/household/tasks/[taskId]/items/route.ts", "src/app/api/household/items/[itemId]/route.ts"]) assert.match(read(f), /await requireUser\(\)/, f);
  const ui = read("src/app/casa/house-app.tsx");
  for (const s of ["Descrição (opcional)", "Lista de itens (opcional): um por linha", "Concluir mesmo assim"]) assert.ok(ui.includes(s), s);
  assert.match(read("src/app/globals.css"), /-webkit-touch-callout: none/);
});

test("convite: um link para o grupo todo, que dá para desativar", () => {
  const sql = read("supabase/migrations/20261223010000_household_group_invite.sql");
  assert.doesNotMatch(sql, /Invite already used/);
  assert.match(sql, /if p_user <> v_user then\n {4}update public\.myryra_household_invites set revoked_at = now\(\)/);
  assert.match(sql, /revoke execute on function public\.myryra_household_invite_revoke\(uuid\) from public, anon;/);
  assert.match(read("src/app/api/household/[houseId]/invite/route.ts"), /export async function DELETE[\s\S]*await requireUser\(\)/);
  const ui = read("src/app/casa/house-app.tsx");
  assert.ok(ui.includes("Um link só para o grupo todo") && ui.includes("Desativar este link"));
  assert.ok(!read("src/app/casa/convite/[token]/invite-client.tsx").includes("já foi usado"));
});
