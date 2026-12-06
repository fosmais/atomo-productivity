const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const route = fs.readFileSync(path.join(__dirname, "../src/app/api/journeys/[journeyId]/agenda/route.ts"), "utf8");
const ui = fs.readFileSync(path.join(__dirname, "../src/app/journey/journey-agenda-planner.tsx"), "utf8");
const trail = fs.readFileSync(path.join(__dirname, "../src/app/journey/journey-trail.tsx"), "utf8");
const availability = fs.readFileSync(path.join(__dirname, "../src/lib/server-availability.ts"), "utf8");

test("GET only proposes: no writes, no RPC", () => {
  const get = route.slice(route.indexOf("export async function GET"), route.indexOf("export async function POST"));
  assert.doesNotMatch(get, /\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
  assert.match(get, /proposeJourneyAgenda\(/);
});

test("POST books only approved items through the database RPC, with user client", () => {
  const post = route.slice(route.indexOf("export async function POST"));
  assert.match(post, /supabase\.rpc\("myryra_book_journey_lesson"/);
  assert.doesNotMatch(route, /createSupabaseAdmin/);
  assert.match(post, /items\.length > 10/);
  assert.match(post, /seen\.has\(missionId\.toLowerCase\(\)\)/);
  assert.match(post, /LEGAL_ACCEPTANCE_REQUIRED/);
});

test("both verbs enforce owner, active journey and MFA", () => {
  assert.match(route, /\.eq\("owner_id", user\.id\)/);
  assert.match(route, /journey\.status !== "active"/);
  assert.match(route, /MFA_REQUIRED/);
});

test("UI requires explicit confirmation before booking", () => {
  assert.match(ui, /Nada é marcado sem a sua confirmação/);
  assert.match(ui, /method: "POST"/);
  assert.match(ui, /Confirmar \$\{selected\.size\}/);
  assert.match(trail, /<JourneyAgendaPlanner key=\{current\.id\} journeyId=\{current\.id\} \/>/);
});

test("soft-deleted events never block free time", () => {
  assert.match(availability, /\.is\("deleted_at", null\)/);
});
