const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 6/7: Painel da vida — indicadores, Life Cost e Life Balance.

test("áreas da vida: cinco, com sugestão para a área sem sonho; classificação por palavras sem IA", () => {
  const lib = read("src/lib/life/life-panel.ts");
  for (const id of ["dinheiro", "saude", "estudo", "lazer", "pessoas"]) assert.match(lib, new RegExp(`id: "${id}"`));
  assert.match(lib, /export function classifyJourney\(title: string\): AreaId \| null/);
  assert.match(lib, /w\.endsWith\("\$"\) \? ` \$\{w\.slice\(0, -1\)\} ` : ` \$\{w\}`/);
  assert.doesNotMatch(lib, /fetch\(|openai|anthropic/i);
});

test("Life Cost: parada 7+ dias ou chegada depois da meta; texto honesto", () => {
  const lib = read("src/lib/life/life-panel.ts");
  assert.match(lib, /if \(input\.idle >= 7\) return \{ kind: "idle", days: input\.idle \};/);
  assert.match(lib, /if \(weeks >= 1\) return \{ kind: "late", weeks, arrival:/);
  assert.match(lib, /"semana" : "semanas"\} depois da sua meta/);
});

test("API /api/mika/life: só leitura, só jornadas ativas do dono, ritmo do Plano realista", () => {
  const r = read("src/app/api/mika/life/route.ts");
  assert.match(r, /requireUser\(\)/);
  assert.match(r, /\.eq\("owner_id", user\.id\)\.eq\("status", "active"\)/);
  assert.match(r, /analyzeJourneyPace\(mine,/);
  assert.match(r, /pace\.status === "on_track" \? target : pace\.suggestedTargetDate/);
  assert.doesNotMatch(r, /\.(insert|update|delete|upsert)\(/);
});

test("Planeja ganha a aba Painel da vida; Você ganha o atalho", () => {
  const p = read("src/app/journey/page.tsx");
  assert.match(p, /\{ id: "painel", label: "Painel da vida", icon: "◎", anchors: \["life-panel"\] \}/);
  assert.match(p, /<section id="life-panel"[\s\S]*<LifePanel \/>/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /\{ label: "Painel da vida", href: "\/journey#life-panel", icon: "◎" \}/);
  const ui = read("src/app/journey/life-panel.tsx");
  for (const s of ["O custo de esperar", "Seus sonhos ativos", "O equilíbrio da sua vida"]) assert.ok(ui.includes(s), s);
});
