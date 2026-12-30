// Testa o limite mensal do WhatsApp num Postgres local (PGlite): npm i --no-save @electric-sql/pglite && node scripts/test-whatsapp-quota-sql.mjs supabase/migrations/20261230190000_whatsapp_monthly_quota.sql
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create table public.myryra_whatsapp_messages (wa_message_id text primary key, wa_id text, created_at timestamptz default now());
insert into public.myryra_whatsapp_messages values ('a','5511900000001',now()),('b','5511900000001',now()),('c','5511900000001',now() - interval '40 days');`);
const sql = fs.readFileSync(process.argv[2], "utf8");
await db.exec(sql); await db.exec(sql); // idempotente
const as = async (role, q, p = []) => { await db.exec(`set role ${role}`); try { return (await db.query(q, p)).rows; } finally { await db.exec("reset role"); } };
const check = (l, c) => { console.log(c ? "ok" : "FAIL", l); if (!c) process.exitCode = 1; };
const denied = async (l, role, q) => { try { await as(role, q); check(l, false); } catch (e) { check(l, e.code === "42501"); } };
const A = "5511900000001", B = "5511900000002", C = "5511900000003";
const count = async () => (await as("service_role", "select public.myryra_whatsapp_count_sent() n"))[0].n;
const gate = async (w, limit = 5, reserve = 2) => (await as("service_role", "select public.myryra_whatsapp_gate($1,$2,$3) v", [w, limit, reserve]))[0].v;
check("começa pelas mensagens deste mês", (await db.query("select sent from public.myryra_whatsapp_usage")).rows[0].sent === 2);
check("abaixo do limite: aberto", (await gate(A)) === "open");
check("conta uma por vez", (await count()) === 3 && (await count()) === 4 && (await count()) === 5);
check("no limite: avisa a pessoa uma vez", (await gate(A)) === "notice" && (await gate(A)) === "closed");
await count();
check("outra pessoa também é avisada", (await gate(B)) === "notice");
await count();
check("reserva acabou: silêncio", (await gate(C)) === "closed");
check("limite maior reabre", (await gate(C, 100)) === "open");
await db.exec("update public.myryra_whatsapp_usage set month = (month - interval '1 month')::date; update public.myryra_whatsapp_limit_notices set month = (month - interval '1 month')::date");
check("mês novo: aberto e contagem do zero", (await gate(A)) === "open" && (await count()) === 1);
await gate(A, 1, 5);
check("avisos do mês passado são apagados", (await db.query("select count(*)::int n from public.myryra_whatsapp_limit_notices")).rows[0].n === 1);
for (const r of ["anon", "authenticated"]) {
  await denied(`${r} não lê o uso`, r, "select * from public.myryra_whatsapp_usage");
  await denied(`${r} não lê os avisos`, r, "select * from public.myryra_whatsapp_limit_notices");
  await denied(`${r} não conta`, r, "select public.myryra_whatsapp_count_sent()");
  await denied(`${r} não consulta o limite`, r, "select public.myryra_whatsapp_gate('5511900000001',1,1)");
}
