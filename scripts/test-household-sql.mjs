// Testa a migração da Casa compartilhada num Postgres local (PGlite): npm i --no-save @electric-sql/pglite && node scripts/test-household-sql.mjs supabase/migrations/20261221090000_household.sql supabase/migrations/20261222230000_household_task_items.sql
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c";
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key);
insert into auth.users values ('${A}'),('${B}'),('${C}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create schema extensions; create function extensions.gen_random_bytes(n int) returns bytea language sql volatile as $$ select decode(substr(md5(random()::text)||md5(random()::text),1,n*2),'hex') $$;
grant usage on schema extensions to authenticated; grant execute on function extensions.gen_random_bytes(int) to authenticated;
grant usage on schema public to authenticated, anon;
`);
for (const f of process.argv.slice(2)) await db.exec(fs.readFileSync(f, "utf8"));
const as = async (u, sql, params = []) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u ?? ""}', false); set role ${u ? "authenticated" : "anon"};`); try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); } };
const expectErr = async (label, p, code) => { try { await p; console.log("FAIL (no error):", label); process.exitCode = 1; } catch (e) { const ok = !code || e.code === code; console.log(ok ? "ok" : "FAIL", label, e.code, ok ? "" : e.message); if (!ok) process.exitCode = 1; } };
const check = (label, cond) => { console.log(cond ? "ok" : "FAIL", label); if (!cond) process.exitCode = 1; };

const [{ myryra_household_create: H }] = await as(A, "select public.myryra_household_create('Casa Santos', 'Felipe')");
check("cria casa", !!H);
check("A vê a casa", (await as(A, "select name from public.myryra_households")).length === 1);
check("B não vê", (await as(B, "select name from public.myryra_households")).length === 0);
check("anon não lê", await as(null, "select 1 from public.myryra_households").then(() => false, () => true));
await expectErr("B não convida em casa alheia", as(B, "select public.myryra_household_invite($1)", [H]), "P0002");
const [{ myryra_household_invite: tok }] = await as(A, "select public.myryra_household_invite($1)", [H]);
check("token 32 hex", /^[0-9a-f]{32}$/.test(tok));
check("B não lê convites direto", await as(B, "select * from public.myryra_household_invites").then(() => false, () => true));
const prev = await as(B, "select * from public.myryra_household_invite_preview($1)", [tok]);
check("prévia: nome e quem convidou", prev[0]?.house_name === "Casa Santos" && prev[0]?.invited_by === "Felipe" && prev[0]?.status === "open");
await as(B, "select public.myryra_household_join($1, 'Samantha')", [tok]);
check("B entrou e vê 2 pessoas", (await as(B, "select * from public.myryra_household_members")).length === 2);
await expectErr("C não usa convite já usado", as(C, "select public.myryra_household_join($1, 'Carla')", [tok]), "23505");
check("B entra de novo sem erro (idempotente)", (await as(B, "select public.myryra_household_join($1, 'Samantha') x", [tok]))[0].x === H);
// tarefas
await expectErr("responsável precisa ser da casa", as(A, "select public.myryra_household_task_save($1, null, 'Lavar louça', $2, null, 'none')", [H, C]), "22023");
const [{ myryra_household_task_save: T1 }] = await as(A, "select public.myryra_household_task_save($1, null, 'Lavar louça', $2, '2026-12-21', 'daily')", [H, B]);
const [{ myryra_household_task_save: T2 }] = await as(B, "select public.myryra_household_task_save($1, null, 'Pagar a luz', null, '2026-12-28', 'none')", [H]);
check("C não vê tarefas", (await as(C, "select * from public.myryra_household_tasks")).length === 0);
check("C não conclui", await as(C, "select public.myryra_household_task_done($1, '2026-12-21')", [T1]).then(() => false, e => e.code === "P0002"));
check("B não escreve direto na tabela", await as(B, "update public.myryra_household_tasks set title='x'").then(() => false, () => true));
check("repetição diária volta no dia seguinte", (await as(B, "select public.myryra_household_task_done($1, '2026-12-21') r", [T1]))[0].r === "repeat"
  && (await as(B, "select due_on::text d, status from public.myryra_household_tasks where id=$1", [T1]))[0].d === "2026-12-22");
check("tarefa atrasada não acumula (base = hoje)", (await as(A, "select public.myryra_household_task_done($1, '2026-12-25') r", [T1])) && (await as(A, "select due_on::text d from public.myryra_household_tasks where id=$1", [T1]))[0].d === "2026-12-26");
check("tarefa única vira feita", (await as(A, "select public.myryra_household_task_done($1, '2026-12-21') r", [T2]))[0].r === "done");
check("concluir de novo não duplica histórico", (await as(A, "select public.myryra_household_task_done($1, '2026-12-21') r", [T2]))[0].r === "done");
const log = await as(B, "select title, user_id::text u from public.myryra_household_task_log order by id");
check("histórico com quem fez", log.length === 3 && log[0].u === B && log[2].title === "Pagar a luz");
// detalhes e lista de itens
const save = "select public.myryra_household_task_save_full($1, $2, $3, null, '2026-12-23', $4, $5, $6) id";
const T3 = (await as(A, save, [H, null, "Compras", "weekly", " Mercado da esquina ", ["Arroz", " Leite "]]))[0].id;
const items = async (u = A) => as(u, "select id, text, done, done_by from public.myryra_household_task_items where task_id=$1 order by position", [T3]);
check("tarefa com descrição e itens na ordem", (await items()).map(i => i.text).join() === "Arroz,Leite" && (await as(B, "select details from public.myryra_household_tasks where id=$1", [T3]))[0].details === "Mercado da esquina");
check("C não vê itens", (await items(C)).length === 0);
const [i1, i2] = await items();
await expectErr("C não marca item", as(C, "select public.myryra_household_item_set($1, true)", [i1.id]), "P0002");
await expectErr("C não adiciona item", as(C, "select public.myryra_household_items_add($1, array['x'])", [T3]), "P0002");
await expectErr("C não apaga item", as(C, "select public.myryra_household_item_delete($1)", [i1.id]), "P0002");
check("anon não chama a função", await as(null, "select public.myryra_household_item_set($1, true)", [i1.id]).then(() => false, () => true));
check("B não escreve direto nos itens", await as(B, "update public.myryra_household_task_items set done=true").then(() => false, () => true));
await as(A, "select public.myryra_household_item_set($1, true)", [i1.id]); await as(B, "select public.myryra_household_item_set($1, true)", [i2.id]);
check("duas pessoas marcam sem se atrapalhar", (await items()).map(i => i.done_by).join() === [A, B].join());
await as(A, save, [H, T3, "Compras do mês", "weekly", "", null]);
check("editar a tarefa não mexe na lista", (await items()).every(i => i.done) && (await as(A, "select details from public.myryra_household_tasks where id=$1", [T3]))[0].details === null);
await as(B, "select public.myryra_household_items_add($1, array['Pão'])", [T3]); await as(B, "select public.myryra_household_item_delete($1)", [i1.id]);
check("adicionar e tirar item", (await items()).map(i => i.text).join() === "Leite,Pão");
await as(A, "select public.myryra_household_task_done($1, '2026-12-23')", [T3]);
check("tarefa repetida volta com a lista desmarcada", (await items()).every(i => !i.done && i.done_by === null));
await expectErr("no máximo 100 itens", as(A, "select public.myryra_household_items_add($1, $2)", [T3, Array(99).fill("x")]), "54000");
await expectErr("item vazio", as(A, "select public.myryra_household_items_add($1, array[' '])", [T3]), "22023");
const before = (await as(A, "select count(*)::int n from public.myryra_household_tasks"))[0].n;
await expectErr("item inválido não deixa tarefa pela metade", as(A, save, [H, null, "Meia", "none", null, ["ok", ""]]), "22023");
check("nada foi criado", (await as(A, "select count(*)::int n from public.myryra_household_tasks"))[0].n === before);
await expectErr("não põe item em tarefa concluída", as(A, "select public.myryra_household_items_add($1, array['x'])", [T2]), "P0002");
await as(A, "select public.myryra_household_task_delete($1)", [T3]);
check("apagar a tarefa apaga a lista", (await items()).length === 0);
// remoção
await expectErr("B não remove A", as(B, "select public.myryra_household_remove($1, $2)", [H, A]), "42501");
await expectErr("dono não sai com outros na casa", as(A, "select public.myryra_household_remove($1, $2)", [H, A]), "23514");
await as(A, "select public.myryra_household_remove($1, $2)", [H, B]);
check("B removido some da casa e da tarefa", (await as(B, "select * from public.myryra_households")).length === 0 && (await as(A, "select assignee_id from public.myryra_household_tasks where id=$1", [T1]))[0].assignee_id === null);
await as(A, "select public.myryra_household_remove($1, $2)", [H, A]);
check("último a sair apaga a casa", (await db.query("select count(*)::int n from public.myryra_households")).rows[0].n === 0 && (await db.query("select count(*)::int n from public.myryra_household_tasks")).rows[0].n === 0);
// limites
for (const n of [1, 2, 3]) await as(C, `select public.myryra_household_create('Casa ${n}', 'Carla')`);
await expectErr("máximo de 3 casas", as(C, "select public.myryra_household_create('Casa 4', 'Carla')"), "23514");
await expectErr("nome curto", as(A, "select public.myryra_household_create('x', 'Felipe')"), "22023");
console.log(process.exitCode ? "SOME FAILED" : "ALL PASSED");
