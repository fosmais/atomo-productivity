const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const ts = require("typescript");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const dir = path.join(root, "src/content/legal");
function load(file) {
  const js = ts.transpileModule(fs.readFileSync(path.join(dir, `${file}.ts`), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(p => load(p.replace("./", "")), mod, mod.exports);
  return mod.exports;
}

test("privacy page shows the 2026-12-30 version, with WhatsApp and Telegram in every section that needs them", () => {
  assert.match(read("src/app/privacidade/page.tsx"), /doc=\{privacy20261230\}/);
  const { privacy20261230: doc } = load("privacy-2026-12-30");
  assert.equal(doc.version, "2026-12-30");
  const text = id => { const s = doc.sections.find(x => x.id === id); return [...s.paragraphs, ...(s.bullets ?? [])].join("\n"); };
  for (const id of ["dados", "ia", "compartilhamento", "retencao"]) { assert.match(text(id), /WhatsApp/, id); assert.match(text(id), /Telegram/, id); }
  assert.match(text("retencao"), /até 90 dias/);
});

test("the publish script records the hash of the exact text on the page", () => {
  const { legalPlainText } = load("plain-text");
  const hash = d => createHash("sha256").update(legalPlainText(d), "utf8").digest("hex");
  assert.ok(read("database/legal/publish_privacy_2026-12-30.sql").includes(`'${hash(load("privacy-2026-12-30").privacy20261230)}'`));
  assert.ok(read("database/legal/publish_legal_2026-12-06.sql").includes(`'${hash(load("privacy-2026-12-06").privacy20261206)}'`)); // the accepted version never changes
});

test("what the policy promises is what the chat does: 90-day log, nothing stored at the AI provider", () => {
  const sql = read("supabase/migrations/20261230160000_chat_log_retention.sql");
  for (const t of ["whatsapp", "telegram"]) assert.match(sql, new RegExp(`delete from public\\.myryra_${t}_messages where created_at < now\\(\\) - interval '90 days'`));
  const core = read("src/lib/mika-chat/core.ts");
  assert.equal(core.match(/responses\.create\(/g).length, core.match(/store: false/g).length);
});
