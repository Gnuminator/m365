import { test } from "node:test";
import assert from "node:assert/strict";
import { drawSample, isoWeekStart, isoWeekLabel } from "../../scripts/board/sample-merged.mjs";

test("iso week start is a Monday", () => {
  assert.equal(new Date(isoWeekStart("2026-W49")).toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(new Date(isoWeekStart("2026-W01")).toISOString(), "2025-12-29T00:00:00.000Z");
});

test("iso week label round trips", () => {
  assert.equal(isoWeekLabel(Date.parse("2026-12-04T10:00:00Z")), "2026-W49");
  assert.equal(isoWeekLabel(Date.parse("2026-12-06T23:59:00Z")), "2026-W49");
  assert.equal(isoWeekLabel(Date.parse("2026-12-07T00:00:00Z")), "2026-W50");
});

test("draws every third merged PR of the week, at most the count", () => {
  const prs = [];
  for (let i = 1; i <= 20; i++) {
    prs.push({ number: i, merged_at: new Date(Date.parse("2026-11-30T00:00:00Z") + i * 3600e3).toISOString() });
  }
  prs.push({ number: 99, merged_at: null });
  prs.push({ number: 98, merged_at: "2026-11-29T23:00:00Z" });
  const r = drawSample({ prs, week: "2026-W49" });
  assert.equal(r.mergedCount, 20);
  assert.deepEqual(r.sample.map((p) => p.number), [3, 6, 9, 12, 15]);
  assert.deepEqual(drawSample({ prs, week: "2026-W49", count: 2 }).sample.map((p) => p.number), [3, 6]);
});

test("fewer than three merged gives an empty sample", () => {
  const prs = [{ number: 1, merged_at: "2026-12-01T00:00:00Z" }, { number: 2, merged_at: "2026-12-02T00:00:00Z" }];
  assert.equal(drawSample({ prs, week: "2026-W49" }).sample.length, 0);
});

test("bad week label throws", () => {
  assert.throws(() => isoWeekStart("2026-49"));
});
