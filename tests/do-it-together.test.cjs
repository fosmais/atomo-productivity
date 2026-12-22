const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");
const { homeHouse } = require("../src/lib/household/home.ts");

test("Você: a casa mostra o que importa agora, no máximo 3 tarefas", () => {
  const task = (id, o = {}) => ({ id, title: id, assigneeId: null, dueOn: null, items: [], ...o });
  const members = [{ userId: "a", name: "Ana" }, { userId: "b", name: "Beto" }];
  const d = { me: "a", houses: [{ id: "1", name: "Praia", members: members.slice(0, 1), tasks: [] }, { id: "2", name: "Santos", members, tasks: [
    task("livre"), task("minha", { assigneeId: "a" }), task("hoje", { dueOn: "2026-12-22", assigneeId: "b", items: [{ done: true }, { done: false }] }), task("atrasada", { dueOn: "2026-12-20" })] }] };
  const h = homeHouse(d, "2026-12-22");
  assert.equal(h.name, "Santos"); assert.equal(h.alone, false); assert.equal(h.more, 1);
  assert.deepEqual(h.tasks.map(x => x.id), ["atrasada", "hoje", "minha"]);
  assert.deepEqual([h.tasks[1].assignee, h.tasks[1].done, h.tasks[1].total, h.tasks[1].today], ["Beto", 1, 2, true]);
  assert.equal(homeHouse({ me: "a", houses: [] }), null);
  assert.equal(homeHouse({ me: "a", houses: [d.houses[0]] }, "2026-12-22").alone, true);
});

test("fazer junto vem na frente: Você, atalhos e página inicial", () => {
  const home = read("src/app/hoje/home-shelves.tsx");
  assert.ok(home.indexOf("<TogetherCard />") < home.indexOf("<ShortcutRow items"));
  assert.match(home, /SHORTCUTS: Shortcut\[\] = \[\n  \{ label: "Casa", href: "\/casa", icon: "🏠" \}, \{ label: "Juntos"/);
  assert.equal(home.split('label: "Casa"').length, 2);
  assert.equal(home.split('label: "Juntos"').length, 2);
  const landing = read("src/app/page.tsx");
  assert.match(landing, /junto com quem você ama/);
  assert.match(landing, /next=%2Fcasa/);
  assert.doesNotMatch(landing, /ChatGPT|Tá combinado/); // no competitor names, nothing not built yet
});

test("painel do dono: segunda semana, só contagens e só service_role", () => {
  const sql = read("supabase/migrations/20261222233000_owner_funnel_together.sql");
  assert.match(sql, /revoke all on function public\.myryra_owner_funnel\(integer\) from public, anon, authenticated;/);
  assert.match(sql, /'together_week2_returned'/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /email|phone|full_name|raw_user_meta/i);
  assert.match(read("src/app/dono/page.tsx"), /week2_eligible !== undefined/);
});
