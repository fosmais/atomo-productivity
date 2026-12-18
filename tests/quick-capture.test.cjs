const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("quick capture opens first on Você from the PWA shortcut (?anotar=1); otherwise it lives in 'Mais da MIKA'", () => {
  const page = read("src/app/hoje/page.tsx");
  assert.match(page, /params\.anotar === "1"/);
  assert.match(page, /\{quickCapture && <div[^>]*><CaptureBar \/><\/div>\}[\s\S]*<HomeShelves/);
  assert.match(page, /\{!quickCapture && <section aria-label="Anotar"><CaptureBar \/><\/section>\}/);
  assert.match(read("src/app/manifest.ts"), /url: "\/hoje\?anotar=1"/);
});

test("one field, local classifier (no AI cost), kind can be changed before saving", () => {
  const bar = read("src/components/capture-bar.tsx");
  assert.match(bar, /classifyCapture\(text\)/);
  assert.doesNotMatch(bar, /openai|\/api\/mika\/companion/i);
  assert.match(bar, /setOverride\(k\.kind\)/);
  for (const k of ["task", "event", "idea", "journey", "lesson", "concierge", "routine"]) assert.match(read("src/lib/capture/classify.ts"), new RegExp(`"${k}"`));
});

test("offline: notes queue on the device and sync when the connection returns", () => {
  const bar = read("src/components/capture-bar.tsx");
  assert.match(bar, /addEventListener\("online", flush\)/);
  assert.match(bar, /writeQueue\(left\)/);
  const sw = read("public/sw.js");
  assert.match(sw, /myryra:capture-queue/);
  assert.match(sw, /kind:"auto"/);
  assert.match(read("src/lib/capture/classify.ts"), /CAPTURE_QUEUE_KEY = "myryra:capture-queue"/);
});

test("classifier rules cover the common Portuguese phrasings", () => {
  const c = read("src/lib/capture/classify.ts");
  for (const w of ["amanhã", "quero aprender", "meu sonho", "todo dia", "jantar", "urgente"]) assert.ok(c.includes(w), w);
});
