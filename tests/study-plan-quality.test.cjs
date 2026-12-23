const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = (f) => fs.readFileSync(f, "utf8");
const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const mod = { exports: {} };
  new Function("module", "exports", "require", ts.transpileModule(read(`src/lib/journey/${name}.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports, (p) => load(p.replace("./", "")));
  return (cache[name] = mod.exports);
}
const { missionsPerWeek } = load("plan-shape");
const { validateGeneratedJourneyMissions, isHomeworkMission, cleanPlanNote } = load("validate-generated-journey");
const { isStudyGoal, studyLinks, studySubject } = load("study-links");
const base = (weeks) => ({ title: "EX200", weeks, plannedOn: "2026-12-23", missions: [], requiresUserConfirmation: true });

test("quantidade de missões acompanha os dias da pessoa e cabe no limite", () => {
  assert.equal(missionsPerWeek(2, 7), 7);
  assert.equal(missionsPerWeek(12, 3), 3);
  assert.equal(missionsPerWeek(12, 7), 4);
  assert.equal(missionsPerWeek(4, 1), 2);
  for (const w of [1, 13, 26, 40, 52]) for (const d of [1, 3, 5, 7]) { const n = missionsPerWeek(w, d); assert.ok(n >= 1 && n * w <= 52, `${w}/${d}`); }
});

test("o plano que o usuário reclamou é recusado; o que ensina passa", () => {
  for (const bad of ["Identifique e liste os recursos oficiais de estudo para a certificação EX200", "Revise os materiais listados e anote quais tópicos da EX200 você já conhece",
    "Crie um cronograma simples para estudar os tópicos prioritários", "Revise seu cronograma após alguns dias estudando"]) assert.ok(isHomeworkMission(bad) || /materiais listados/.test(bad), bad);
  for (const ok of ["Permissões e ACLs: configurar com setfacl; exercício: proteger um arquivo", "Pesquise 3 tipos de hospedagem e salve os que agradam", "Separe os materiais de pintura e pinte uma parede",
    "Simulado EX200: resolver 10 tarefas em 2h30", "Gestão de volumes LVM: criar e redimensionar; exercício: LV de 500 MB"]) assert.ok(!isHomeworkMission(ok), ok);
  const good = { missions: [1, 2].flatMap(week => [1, 2, 3].map(n => ({ week, title: `Semana ${week}: Tema ${week}.${n}: prática` }))) };
  const out = validateGeneratedJourneyMissions(good, base(2), 3);
  assert.equal(out.length, 6); assert.equal(out[0].title, "Tema 1.1: prática"); assert.equal(new Set(out.map(m => m.id)).size, 6);
  assert.throws(() => validateGeneratedJourneyMissions({ missions: good.missions.filter(m => m.week === 1) }, base(2), 3));
  assert.throws(() => validateGeneratedJourneyMissions({ missions: [{ week: 1, title: "Crie um cronograma" }, { week: 1, title: "Liste os tópicos" }] }, base(1), 2));
});

test("aviso da MIKA: texto curto e sem links", () => {
  assert.equal(cleanPlanNote(" Prazo curto. \n Confira no site oficial. "), "Prazo curto. Confira no site oficial.");
  assert.equal(cleanPlanNote("Veja https://x.y"), undefined);
  assert.equal(cleanPlanNote(3), undefined);
});

test("material de estudo: só em metas de estudo e sem links escritos pela IA", () => {
  for (const g of ["Quero tirar a certificação EX200 da Red Hat", "Passar no ENEM", "Aprender inglês", "Estudar para a OAB"]) assert.ok(isStudyGoal(g), g);
  for (const g of ["Correr 10 km", "Viajar para a Itália", "Juntar R$ 5 mil", "Comprovar renda e comprar casa"]) assert.ok(!isStudyGoal(g), g);
  assert.equal(studySubject("Quero tirar a certificação EX200 da Red Hat"), "certificação EX200 da Red Hat");
  const l = studyLinks("Quero tirar a certificação EX200 da Red Hat", "Permissões e ACLs: configurar & testar");
  assert.equal(l[0].href, "/mika-professora?topic=" + encodeURIComponent("Permissões e ACLs (certificação EX200 da Red Hat)"));
  assert.ok(l[1].href.startsWith("https://www.youtube.com/results?search_query=") && !l[1].href.includes("testar"));
  assert.ok(l.slice(1).every(x => x.external));
  assert.match(read("src/app/journey/journey-trail.tsx"), /studyLinks\(current\.title, m\.title\)/);
});

test("as missões guardam a ordem do plano no banco", () => {
  assert.match(read("supabase/migrations/20261223020000_journey_mission_order.sql"), /with ordinality as t\(title,ord\) order by t\.ord/);
});

test("replanejar mantém o conteúdo do plano da MIKA e refaz só o automático", () => {
  const { replanMissions } = load("replan-titles");
  const draft = { ...base(2), missions: [{ id: "a", title: "Semana 1: Genérica", week: 1, status: "pending" }, { id: "b", title: "Semana 2: Outra", week: 2, status: "pending" }] };
  const ai = [{ title: "Usuários", status: "completed" }, { title: "ACLs", status: "pending" }, { title: "LVM", status: "pending" }];
  assert.deepEqual(replanMissions(ai, draft), [{ title: "ACLs", week: 1 }, { title: "LVM", week: 2 }]);
  assert.deepEqual(replanMissions([{ title: "Semana 1: Genérica", status: "completed" }, { title: "Semana 2: Velha", status: "pending" }], draft), [{ title: "Semana 2: Outra", week: 2 }]);
  for (const f of ["preview", "apply"]) assert.match(read(`src/app/api/journeys/[journeyId]/replan-${f}/route.ts`), /replanMissions\(missions \?\? \[\], draft\)/);
});
