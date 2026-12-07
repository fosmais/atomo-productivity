const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const read = p => fs.readFileSync(p, "utf8");

test("concierge plan builds only safe links and valid future events", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  fs.writeFileSync("/tmp/cplan.mts", read("src/lib/concierge/plan.ts").replace(/^import type .*$/m, ""));
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `
    import("/tmp/cplan.mts").then(m => {
      const n = (o) => Object.assign({ query: null, area: null, destination: null, message: null, city: null, checkIn: null, checkOut: null, guests: null, eventTitle: null, eventDate: null, eventTime: null, durationMinutes: null }, o);
      const tastes = { city: "São Paulo", homeAddress: "Rua A, 10", transport: "uber" };
      const now = Date.parse("2026-12-07T12:00:00Z");
      const plan = m.buildPlan({ summary: "ok", steps: ["a"], actions: [
        n({ kind: "restaurants", label: "Ver italianos", query: "italiano", area: "@casa" }),
        n({ kind: "uber", label: "Chamar Uber", destination: "@casa" }),
        n({ kind: "whatsapp", label: "Convidar", message: "Vamos jantar?" }),
        n({ kind: "calendar", label: "Agenda", eventTitle: "Jantar", eventDate: "2026-12-11", eventTime: "20:00", durationMinutes: 120 }),
        n({ kind: "hotel", label: "Hotel", city: "Belo Horizonte", checkIn: "2026-12-10", checkOut: "2026-12-09", guests: 99 }),
        n({ kind: "calendar", label: "Passado", eventTitle: "X", eventDate: "2020-01-01", eventTime: "10:00" }),
        n({ kind: "evil", label: "x", query: "javascript:alert(1)" }),
      ] }, tastes, now);
      console.log(JSON.stringify(plan));
    })`]).toString();
  const plan = JSON.parse(out);
  const kinds = plan.actions.map(a => a.kind);
  assert.deepEqual(kinds, ["restaurants", "uber", "whatsapp", "calendar", "hotel"]); // invalid kind and past event dropped
  for (const a of plan.actions.filter(a => a.href)) assert.match(a.href, /^https:\/\/(www\.google\.com|m\.uber\.com|wa\.me|www\.booking\.com)\//);
  assert.match(plan.actions[0].href, /Rua%20A%2C%2010/);           // @casa resolved server-side
  const ev = plan.actions[3].event;
  assert.equal(ev.startsAt, "2026-12-11T23:00:00.000Z");            // 20:00 São Paulo
  assert.equal(new Date(ev.endsAt) - new Date(ev.startsAt), 120 * 60000);
  assert.doesNotMatch(plan.actions[4].href, /checkout=/);           // checkout before checkin dropped
  assert.match(plan.actions[4].href, /group_adults=2/);             // guests clamped
});

test("concierge route: limits, never sends addresses to the model, Resolve + Meus gostos wired", () => {
  const api = read("src/app/api/mika/concierge-plan/route.ts");
  assert.match(api, /checkConciergeRateLimit/);
  assert.match(api, /requireUser\(\)/);
  assert.doesNotMatch(api, /homeAddress:\s*tastes\.homeAddress|workAddress:\s*tastes\.workAddress/);
  assert.match(api, /hasHomeAddress: Boolean\(tastes\.homeAddress\)/);
  assert.match(read("src/app/resolve/resolve-hub.tsx"), /<AskMika/);
  assert.match(read("src/app/meus-gostos/page.tsx"), /Veja a MIKA usando seus gostos agora/);
});
