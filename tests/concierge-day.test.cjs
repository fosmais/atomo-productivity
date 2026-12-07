const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const read = p => fs.readFileSync(p, "utf8");

test("concierge day helpers behave (leave-by, checklist, weather, online links)", () => {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 22) return; // strip-types needs Node 22+
  fs.copyFileSync("src/lib/concierge/day.ts", "/tmp/concierge-day.mts");
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `
    import("/tmp/concierge-day.mts").then(m => console.log(JSON.stringify({
      phys: [m.isPhysicalPlace("Av. Paulista, 1000"), m.isPhysicalPlace("https://meet.google.com/x"), m.isPhysicalPlace("online")],
      uber: m.leaveBy("2026-12-07T17:00:00.000Z", "uber", 30).leaveAtIso,
      est: m.leaveBy("2026-12-07T17:00:00.000Z", undefined, undefined).estimated,
      doc: m.prepChecklist("Consulta com dentista").length > 0, none: m.prepChecklist("Almoço").length,
      rain: m.weatherAdvice([{ hour: 17, rainProbability: 70, temperature: 22 }])[0]
    })))`]).toString();
  const r = JSON.parse(out);
  assert.deepEqual(r.phys, [true, false, false]);
  assert.equal(r.uber, "2026-12-07T16:20:00.000Z");
  assert.equal(r.est, true);
  assert.equal(r.doc, true);
  assert.equal(r.none, 0);
  assert.match(r.rain, /guarda-chuva/);
});

test("concierge route is read-only and sends only the city to the weather service", () => {
  const api = read("src/app/api/mika/concierge-day/route.ts");
  assert.doesNotMatch(api, /\.(insert|update|upsert|delete|rpc)\(/);
  assert.match(api, /requireUser\(\)/);
  assert.doesNotMatch(api, /homeAddress|workAddress/);
  assert.match(read("src/app/hoje/home-shelves.tsx"), /\/api\/mika\/concierge-day/);
  assert.match(read("src/lib/tastes/schema.ts"), /travelMinutes/);
});
