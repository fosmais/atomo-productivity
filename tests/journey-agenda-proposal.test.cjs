const test = require("node:test");
const assert = require("node:assert/strict");
const { proposeJourneyAgenda, bookingErrorCode } = require("../src/lib/journey/agenda-proposal.ts");

const tz = "America/Sao_Paulo";
// Mon 2026-12-07 09:00-18:00 BRT (12:00-21:00 UTC) and following days
const day = (d, h1 = 12, h2 = 21) => ({ start: new Date(Date.UTC(2026, 11, d, h1)), end: new Date(Date.UTC(2026, 11, d, h2)) });
const missions = [1, 2, 3, 4].map(i => ({ id: `m${i}`, title: `Missão ${i}` }));
const now = new Date(Date.UTC(2026, 11, 6, 15)); // Sun 12:00 BRT

test("one mission per day, in order, 20-minute blocks inside free time", () => {
  const r = proposeJourneyAgenda(missions.slice(0, 3), [day(7), day(8), day(9)], { now, timeZone: tz });
  assert.equal(r.items.length, 3);
  assert.deepEqual(r.items.map(i => i.missionId), ["m1", "m2", "m3"]);
  const days = r.items.map(i => i.startsAt.slice(0, 10));
  assert.deepEqual(days, ["2026-12-07", "2026-12-08", "2026-12-09"]);
  for (const i of r.items) assert.equal(new Date(i.endsAt) - new Date(i.startsAt), 20 * 60000);
  // buffer: first slot starts 10 min after window start, aligned to 15 min -> 12:15 UTC
  assert.equal(r.items[0].startsAt, "2026-12-07T12:15:00.000Z");
});

test("never proposes after the journey target date", () => {
  const r = proposeJourneyAgenda(missions, [day(7), day(8), day(9), day(10)], { now, timeZone: tz, targetDate: "2026-12-08" });
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.unscheduled.map(u => [u.missionId, u.reason]), [["m3", "after_target_date"], ["m4", "after_target_date"]]);
});

test("respects lead time from now and skips intervals too short", () => {
  const nowLate = new Date(Date.UTC(2026, 11, 7, 20, 30)); // 17:30 BRT, window ends 18:00
  const r = proposeJourneyAgenda(missions.slice(0, 1), [day(7), { start: new Date(Date.UTC(2026, 11, 8, 12)), end: new Date(Date.UTC(2026, 11, 8, 12, 30)) }, day(9)], { now: nowLate, timeZone: tz });
  assert.equal(r.items[0].startsAt.slice(0, 10), "2026-12-09");
});

test("reports missions without free time", () => {
  const r = proposeJourneyAgenda(missions.slice(0, 2), [day(7)], { now, timeZone: tz });
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.unscheduled, [{ missionId: "m2", title: "Missão 2", reason: "no_free_slot" }]);
});

test("caps the number of proposals", () => {
  const r = proposeJourneyAgenda(missions, [day(7), day(8), day(9), day(10)], { now, timeZone: tz, maxItems: 2 });
  assert.equal(r.items.length, 2);
  assert.equal(r.unscheduled.length, 2);
});

test("maps booking RPC errors to stable codes", () => {
  assert.equal(bookingErrorCode("23P01"), "conflict");
  assert.equal(bookingErrorCode("23505"), "already_scheduled");
  assert.equal(bookingErrorCode("P0002"), "not_found");
  assert.equal(bookingErrorCode("22023"), "invalid_time");
  assert.equal(bookingErrorCode(undefined), "failed");
});
