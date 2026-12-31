const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

// en.ts is a plain object literal of JSON strings: parse it without a TS toolchain.
function loadEN() {
  const src = read("src/lib/i18n/en.ts");
  const body = src.slice(src.indexOf("{") , src.lastIndexOf("}") + 1).replace(/,\s*}$/, "}");
  return JSON.parse(body);
}
const EN = loadEN();

const PHASE1 = [
  "src/app/hoje/home-shelves.tsx", "src/app/hoje/first-day.tsx", "src/components/step-card.tsx", "src/app/login/page.tsx", "src/app/planos/page.tsx", "src/app/planos/pricing-cards.tsx",
  "src/app/planos/subscription-panel.tsx", "src/app/rotinas/page.tsx", "src/components/mika-help-desk.tsx", "src/components/agenda-card.tsx", "src/components/agenda-change-card.tsx", "src/components/push-toggle.tsx", "src/components/push-invite.tsx", "src/components/shelf.tsx",
  // phase 2: inside the planets
  "src/app/journey/journey-trail.tsx", "src/app/journey/page.tsx", "src/app/journey/journey-pace-panel.tsx", "src/app/journey/journey-agenda-planner.tsx", "src/app/journey/dream-movement-panel.tsx",
  "src/app/mika-professora/page.tsx", "src/app/mika-professora/lesson-series.tsx", "src/app/resolve/ask-mika.tsx", "src/app/resolve/resolve-hub.tsx",
  "src/app/resolve/price-watch.tsx", "src/app/resolve/decide-card.tsx", "src/app/resolve/trip-card.tsx", "src/app/dashboard/task-kanban.tsx", "src/app/dashboard/calendar-events.tsx",
];
const SAME_IN_ENGLISH = new Set(["MYRYRA", "MIKA", "✦ MIKA", "Free", "Pro", "Premium", "support@myryra.com", "🚗 Uber", "Google Calendar", "Smart Calendar", "Smart Calendar · Beta"]);

test("every wrapped Portuguese text on the phase-1 screens has an English translation", () => {
  const missing = [];
  for (const f of PHASE1) {
    const s = read(f);
    const found = [...s.matchAll(/<T>\{"((?:[^"\\]|\\.)*)"\}<\/T>/g), ...s.matchAll(/(?<![\w.])t[rx]?\("((?:[^"\\]|\\.)*)"/g)].map(m => JSON.parse(`"${m[1]}"`));
    for (const k of found) if (!(k in EN) && !SAME_IN_ENGLISH.has(k)) missing.push(`${f}: ${k}`);
  }
  assert.deepEqual(missing, []);
});

test("placeholders survive translation", () => {
  for (const [pt, en] of Object.entries(EN)) {
    const vars = s => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    assert.equal(vars(en), vars(pt), pt);
  }
});

test("language switch: cookie, Português/English, saved on the account for routines", () => {
  const ui = read("src/components/i18n.tsx");
  assert.ok(ui.includes("LOCALE_COOKIE") && ui.includes('"English"') && ui.includes('"Português"'));
  assert.ok(ui.includes("updateUser({ data: { locale } })"));
  assert.ok(read("src/lib/i18n/locale.ts").includes('LOCALE_COOKIE = "myryra_lang"'));
  assert.ok(read("src/app/layout.tsx").includes("<LangSync"));
  for (const f of ["src/components/universe-nav.tsx", "src/app/login/page.tsx", "src/app/hoje/page.tsx"]) assert.ok(read(f).includes("<LanguageSwitch"), f);
});

test("MIKA answers in English when the person uses English", () => {
  for (const f of ["src/app/api/mika/companion/route.ts", "src/app/api/mika/decide/route.ts", "src/app/api/mika/lessons/chat/route.ts", "src/app/api/support/mika/route.ts", "src/app/api/journeys/ai-preview/route.ts"]) {
    assert.ok(read(f).includes("aiLanguageRule(localeFromRequest(request))"), f);
  }
  assert.ok(read("src/lib/routines/smart.ts").includes("user_metadata?.locale"));
  assert.match(read("src/lib/i18n/locale.ts"), /Reply|Write every text you return/);
});
