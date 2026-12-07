const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const read = p => fs.readFileSync(p, "utf8");
/** plan.ts copied to /tmp with its trip dependency (type-only imports removed). */
function planSource() {
  fs.writeFileSync("/tmp/ctrip.mts", read("src/lib/concierge/trip.ts"));
  return read("src/lib/concierge/plan.ts").replace(/^import type .*$/m, "").replace(/from "@\/lib\/concierge\/trip"/, 'from "/tmp/ctrip.mts"');
}

test("concierge plan builds only safe links and valid future events", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  fs.writeFileSync("/tmp/cplan.mts", planSource());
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

test("concierge uses device location (@aqui) without home address, only in links", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  fs.writeFileSync("/tmp/cplan2.mts", planSource());
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `
    import("/tmp/cplan2.mts").then(m => {
      const n = (o) => Object.assign({ query: null, area: null, destination: null, message: null, city: null, checkIn: null, checkOut: null, guests: null, eventTitle: null, eventDate: null, eventTime: null, durationMinutes: null }, o);
      const plan = m.buildPlan({ summary: "ok", steps: [], actions: [
        n({ kind: "restaurants", label: "Italianos", query: "italiano", area: "@casa" }),
        n({ kind: "restaurants", label: "Perto", query: "pizza", area: null }),
      ] }, { city: "Porto Alegre" }, Date.now(), { lat: -30.03456, lng: -51.21789 });
      console.log(JSON.stringify(plan.actions.map(a => a.href)));
    })`]).toString();
  const hrefs = JSON.parse(out);
  assert.equal(hrefs[0], "https://www.google.com/maps/search/italiano/@-30.035,-51.218,15z");
  assert.equal(hrefs[1], "https://www.google.com/maps/search/pizza/@-30.035,-51.218,15z");
  const api = read("src/app/api/mika/concierge-plan/route.ts");
  assert.match(api, /hasCurrentLocation: Boolean\(here\)/);
  assert.doesNotMatch(api, /lat: here|lng: here|here\.lat/);   // coordinates never go to the model
});

test("Google Places: never receives the saved home address; key server-only; attribution shown", () => {
  if (Number(process.versions.node.split(".")[0]) < 22) return;
  fs.writeFileSync("/tmp/cplan3.mts", planSource());
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `
    import("/tmp/cplan3.mts").then(m => {
      const n = (o) => Object.assign({ query: null, area: null, destination: null, message: null, city: null, checkIn: null, checkOut: null, guests: null, eventTitle: null, eventDate: null, eventTime: null, durationMinutes: null }, o);
      const plan = m.buildPlan({ summary: "ok", steps: [], actions: [
        n({ kind: "restaurants", label: "A", query: "italiano", area: "@casa" }),
        n({ kind: "restaurants", label: "B", query: "sushi", area: "Moinhos de Vento" }),
        n({ kind: "hotel", label: "H", city: "Gramado" }),
      ] }, { city: "Porto Alegre", homeAddress: "Rua Secreta, 99" }, Date.now(), null);
      console.log(JSON.stringify(plan.actions.map(a => a.search)));
    })`]).toString();
  const searches = JSON.parse(out);
  assert.deepEqual(searches[0], { query: "italiano", kind: "restaurant", city: "Porto Alegre" });
  assert.equal(searches[1].city, "Moinhos de Vento");
  assert.deepEqual(searches[2], { query: "hotel", kind: "lodging", city: "Gramado" });
  assert.doesNotMatch(out, /Rua Secreta/);
  const places = read("src/lib/concierge/places.ts");
  assert.match(places, /import "server-only"/);
  assert.match(places, /process\.env\.GOOGLE_PLACES_API_KEY/);
  assert.match(read("src/app/api/mika/concierge-plan/route.ts"), /const \{ search, \.\.\.rest \} = a;/); // internal terms stripped
  assert.match(read("src/app/resolve/ask-mika.tsx"), /Google Maps/);
});
