const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// Roteiro 3/7: a primeira missão é guiada (entender → 10 minutos → concluir).

test("guia aparece só enquanto a jornada ativa não tem nenhuma missão concluída", () => {
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /current\.status === "active" && !loading && missions\.length > 0 && done === 0 && firstPending === 0 && \(\n\s+<FirstMissionGuide/);
  // completion reuses the trail's flow (MYRA ledger check + lesson gate), never a new endpoint
  assert.match(trail, /onComplete=\{\(\) => void complete\(missions\[0\]\)\}/);
  assert.match(trail, /isLesson=\{!!educationalLessonFor\(missions\[0\]\.title\)\}/);
});

test("guia: três passos, cronômetro de 10 minutos guardado no aparelho e ajuda da MIKA", () => {
  const g = read("src/app/journey/first-mission-guide.tsx");
  assert.match(g, /FIRST_MISSION_MINUTES = 10/);
  assert.match(g, /localStorage\.setItem\(storageKey\(mission\.id\), String\(at\)\)/);
  assert.match(g, /new CustomEvent\("myryra:open-mika"/);
  assert.match(g, /id="first-mission"/);
  for (const s of ["Entenda o passo", "Faça por 10 minutos", "Conclua e ganhe +10 MYRAs"]) assert.ok(g.includes(s), s);
  assert.doesNotMatch(g, /fetch\(/); // no new server calls
});

test("depois de criar a jornada, 'Começar minha 1ª missão' leva ao guia; 1ª vitória convida a ativar avisos", () => {
  assert.match(read("src/app/dashboard/mika-journey-planner.tsx"), /href="#first-mission"[^>]*>Começar minha 1ª missão/);
  assert.match(read("src/app/journey/page.tsx"), /TRAIL_ANCHORS = \["first-mission", "journey-trail"/);
  const trail = read("src/app/journey/journey-trail.tsx");
  assert.match(trail, /setFirstWin\(missions\.every\(m => m\.status !== "completed"\)\)/);
  assert.match(trail, /\{firstWin && <div[\s\S]*href="\/hoje#avisos"/);
});
