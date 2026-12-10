const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("memória: corrigir, ensinar e apagar cada lembrança na conversa", () => {
  const chat = read("src/components/companion-chat.tsx");
  assert.match(chat, /aria-label=\{`Corrigir: \$\{item\}`\}/);
  assert.match(chat, /aria-label="Ensinar algo à MIKA"/);
  assert.match(chat, /aria-label=\{`Esquecer: \$\{item\}`\}/);
  assert.match(chat, /companion_memory_everywhere: v/);
});

test("memória nas aulas e no planejamento: só com opt-in e consentimento 18+, lida pela sessão da pessoa", () => {
  const ctx = read("src/lib/companion/memory-context.ts");
  assert.match(ctx, /user_metadata\?\.companion_memory_everywhere !== true\) return ""/);
  assert.match(ctx, /if \(!data\?\.consented_at \|\| !data\.adult_confirmed\) return ""/);
  assert.match(ctx, /não comente temas pessoais ou sensíveis/);
  assert.match(read("src/app/api/mika/lessons/chat/route.ts"), /await memoryContext\(supabase, user\)/);
  assert.match(read("src/app/api/journeys/ai-preview/route.ts"), /await memoryContext\(supabase, user\)/);
});
