const test = require("node:test");
const assert = require("node:assert/strict");
const { validateEditalExtraction } = require("../src/lib/concurso/edital.ts");
const { buildConcursoDraft } = require("../src/lib/concurso/study-plan.ts");

const today = new Date("2026-12-07T12:00:00Z");
const subjects = [
  { name: "Direito Constitucional", weight: 3, topics: ["Direitos fundamentais", "Organização do Estado"] },
  { name: "Português", weight: 2, topics: ["Interpretação de texto"] },
  { name: "Raciocínio Lógico", weight: 1, topics: [] },
];

test("extraction keeps only bounded plain text and drops junk", () => {
  const e = validateEditalExtraction({
    contest: "TRT 2ª Região <script>", role: "Analista", board: "FCC", examDate: "2027-04-31",
    subjects: [{ name: "Português", weight: 99, topics: ["Crase", 5, "x".repeat(200)] }, { name: "português", weight: 1 }, { name: "" }],
  });
  assert.equal(e.contest, "TRT 2ª Região script");
  assert.equal(e.examDate, null);              // 31 April does not exist
  assert.equal(e.subjects.length, 1);           // duplicate and empty removed
  assert.equal(e.subjects[0].weight, 10);       // clamped
  assert.equal(e.subjects[0].topics[1].length, 80);
  assert.throws(() => validateEditalExtraction({ contest: "X", subjects: [] }), /matérias/);
});

test("plan fills every week with 2 missions and respects the snapshot contract", () => {
  const d = buildConcursoDraft({ contest: "TRT", examDate: "2027-04-05", subjects }, today);
  assert.equal(d.missions.length, d.weeks * 2);
  assert.ok(d.weeks <= 52 && d.weeks >= 2);
  assert.equal(new Set(d.missions.map(m => m.id)).size, d.missions.length);
  assert.ok(d.missions.every(m => m.title.length <= 160 && m.status === "pending"));
  assert.equal(d.title, "Concurso: TRT");
  assert.equal(d.targetDate, "2027-04-05");
});

test("heavier subjects get more weeks, every subject appears, final weeks are mock + review", () => {
  const d = buildConcursoDraft({ contest: "TRT", examDate: "2027-04-05", subjects }, today);
  const w = Object.fromEntries(d.allocation.map(a => [a.subject, a.weeks]));
  assert.ok(w["Direito Constitucional"] > w["Português"] && w["Português"] >= w["Raciocínio Lógico"]);
  assert.ok(w["Raciocínio Lógico"] >= 1);
  const last = d.missions.slice(-2).map(m => m.title).join(" | ");
  assert.match(last, /Último simulado/);
  assert.match(last, /Revisão final/);
  // no subject studied two weeks in a row when avoidable
  const studies = d.missions.filter(m => m.id.endsWith("-study")).map(m => m.title.replace(/^Semana \d+: Estudar /, "").split(" — ")[0]);
  const repeats = studies.filter((s, i) => i > 0 && s === studies[i - 1]).length;
  assert.ok(repeats <= Math.max(0, w["Direito Constitucional"] - (studies.length - w["Direito Constitucional"]) - 1));
});

test("rejects exams too close or in the past", () => {
  assert.throws(() => buildConcursoDraft({ contest: "X", examDate: "2026-12-10", subjects }, today), /1 semana/);
  assert.throws(() => buildConcursoDraft({ contest: "X", examDate: "2026-11-01", subjects }, today), /1 semana/);
});

const fs = require("node:fs"); const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
test("concurso routes: review before save, signed snapshot, explicit confirmation", () => {
  const analyze = read("src/app/api/journeys/concurso/analyze/route.ts");
  const plan = read("src/app/api/journeys/concurso/plan/route.ts");
  const ui = read("src/app/concurso/concurso-wizard.tsx");
  assert.match(analyze, /requireUser\(\)/); assert.match(analyze, /checkConciergeRateLimit/); assert.match(analyze, /store: false/);
  assert.match(analyze, /%PDF-/); assert.match(analyze, /validateEditalExtraction/);
  assert.doesNotMatch(analyze, /\.insert\(|\.rpc\(|createSupabaseAdmin/);
  assert.match(plan, /storeJourneySnapshot/); assert.doesNotMatch(plan, /createSupabaseAdmin/);
  assert.match(ui, /\/api\/journeys\/confirm/); assert.match(ui, /confirmed: true/);
});
