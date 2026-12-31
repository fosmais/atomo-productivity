const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("one MIKA brain for WhatsApp and Telegram", () => {
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /export async function handleChatMessage\(ch: Channel, m: ChatInbound\)/);
  assert.doesNotMatch(core, /myryra_whatsapp|myryra_telegram/);          // tables come from the channel
  assert.match(read("src/app/api/whatsapp/webhook/route.ts"), /handleChatMessage\(WHATSAPP, m\)/);
  assert.match(read("src/app/api/telegram/webhook/route.ts"), /handleChatMessage\(TELEGRAM, m\)/);
});

test("Telegram webhook is authenticated and only reads private chats", () => {
  const route = read("src/app/api/telegram/webhook/route.ts");
  assert.ok(route.indexOf("validSecret(") < route.indexOf("request.text()"));
  const bot = read("src/lib/telegram/bot.ts");
  assert.match(bot, /timingSafeEqual/);
  assert.match(bot, /m\.chat\?\.type !== "private"/);
  assert.match(bot, /secret_token: process\.env\.TELEGRAM_WEBHOOK_SECRET/);
  assert.doesNotMatch(bot, /console\.(log|error)/);                         // the token never reaches logs
  assert.match(bot, /\.replace\(\/\\\*\/g, ""\)/);                          // plain text: no markdown parsing errors
});

test("linking: t.me deep link with a one-time code; /start <code> is accepted", () => {
  assert.match(read("src/app/api/telegram/link/route.ts"), /https:\/\/t\.me\/\$\{bot\}\?start=\$\{code\}/);
  assert.match(read("src/lib/whatsapp/brain.ts"), /LINK_CODE = \/\^\(\?:\\\/start\\s\+\|mika\\s\*\)\?\(\\d\{6\}\)\$\/i/);
  const setup = read("src/app/api/telegram/setup/route.ts");
  assert.match(setup, /hasUnlimitedAccess/);
  // owner-only until TELEGRAM_PUBLIC=true
  assert.match(read("src/app/api/telegram/link/route.ts"), /process\.env\.TELEGRAM_PUBLIC === "true" \|\| await hasUnlimitedAccess/);
  assert.match(read("supabase/migrations/20261216160000_telegram.sql"), /grant select, delete on public\.myryra_telegram_links to authenticated/);
});

test("Telegram tables: RLS on, codes and messages server-only", () => {
  const sql = read("supabase/migrations/20261216160000_telegram.sql");
  for (const t of ["myryra_telegram_links", "myryra_telegram_link_codes", "myryra_telegram_messages"]) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(sql, /revoke all on public\.myryra_telegram_link_codes from anon, authenticated/);
  assert.match(sql, /revoke all on public\.myryra_telegram_messages from anon, authenticated/);
});

test("connecting also makes sure Telegram knows the webhook (no manual step needed)", () => {
  const link = read("src/app/api/telegram/link/route.ts");
  assert.ok(link.indexOf("ensureWebhook(") < link.indexOf("myryra_telegram_link_codes"));
  assert.match(read("src/lib/telegram/bot.ts"), /if \(info\?\.result\?\.url === want\) return true;/);
});

test("'crie meu treino' gets the content, not a to-do", () => {
  const core = read("src/lib/mika-chat/core.ts");
  assert.match(core, /enum: \["event", "task", "view", "content", "concierge", "lesson", "journey", "none"\]/);
  assert.match(core, /'content': a pessoa pede para VOCÊ criar ou escrever algo agora \(treino/);
  assert.match(core, /if \(u\.route === "content" && u\.reply\.trim\(\)\)/);
  assert.match(core, /max_output_tokens: 1500/);
});

test("compromisso sem o quê/quando: a MIKA pergunta em vez de anotar o pedido como tarefa; /start mostra o menu", () => {
  const fs = require("node:fs"); const ts = require("typescript");
  const src = fs.readFileSync("src/lib/whatsapp/brain.ts", "utf8");
  const mod = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(mod, mod.exports, require);
  const { quickIntent, isVagueEventRequest } = mod.exports;
  for (const t of ["Abrir um compromisso pra mim na minha agenda", "marcar uma reunião", "quero agendar uma consulta", "coloca um evento na agenda"]) assert.deepEqual(quickIntent(t), { kind: "ask_event" }, t);
  for (const t of ["marcar dentista quinta às 15h", "reunião amanhã 9h", "agenda", "anotar marcar consulta", "comprar pão"]) assert.ok(!isVagueEventRequest(t) || quickIntent(t)?.kind !== "ask_event", t);
  assert.deepEqual(quickIntent("/start"), { kind: "help" });
  assert.deepEqual(quickIntent("/start abc123"), { kind: "help" });
  const core = fs.readFileSync("src/lib/mika-chat/core.ts", "utf8");
  assert.match(core, /if \(u\.route === "event"\) \{[\s\S]*return ASK_EVENT;/);
  assert.doesNotMatch(core, /u\.route === "event" \|\| u\.route === "task"\) return createTask/);
});
