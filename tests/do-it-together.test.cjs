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

test("Você: a casa aparece só para quem tem uma, sem mudar os atalhos nem a página inicial", () => {
  const home = read("src/app/hoje/home-shelves.tsx"), card = read("src/app/hoje/house-card.tsx");
  assert.ok(home.indexOf('id="home-deal"') < home.indexOf("<HouseCard />") && home.indexOf("<HouseCard />") < home.indexOf('aria-label={t("Atalhos")}'));
  assert.match(card, /if \(!house \|\| \(!house\.tasks\.length && !house\.alone\)\) return null;/);
});

test("painel do dono: segunda semana, só contagens e só service_role", () => {
  const sql = read("supabase/migrations/20261230230000_owner_funnel_second_week.sql");
  assert.match(sql, /revoke all on function public\.myryra_owner_funnel\(integer\) from public, anon, authenticated;/);
  assert.match(sql, /'together_week2_returned'/);
  assert.match(sql, /myryra_deal_replies/);
  assert.match(sql, /Semana de \[0-9\]/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /email|phone|full_name|raw_user_meta/i);
  assert.match(read("src/app/dono/page.tsx"), /week2_eligible !== undefined/);
});
