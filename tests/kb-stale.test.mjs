import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { findStale, readRecords, report } from "../scripts/kb/stale.mjs";

const rec = (id, nextReview, over = {}) => ({
  id,
  services: ["entra"],
  status: "published",
  trust: nextReview ? { label: "checked-against-docs", nextReview } : { label: "unverified" },
  ...over,
});

test("a past review date is stale and a future one is not", () => {
  const stale = findStale([rec("past", "2026-11-01"), rec("future", "2027-03-01")], "2026-12-03");
  assert.deepEqual(stale.map((s) => s.id), ["past"]);
  assert.equal(stale[0].daysPast, 32);
});

test("the review day itself is not stale yet", () => {
  assert.deepEqual(findStale([rec("today", "2026-12-03")], "2026-12-03"), []);
  assert.equal(findStale([rec("yesterday", "2026-12-02")], "2026-12-03").length, 1);
});

test("records with no nextReview and retired records are skipped", () => {
  const stale = findStale([rec("never-checked", null), rec("gone", "2026-01-01", { status: "retired" })], "2026-12-03");
  assert.deepEqual(stale, []);
});

test("oldest review first, ties by id", () => {
  const stale = findStale([rec("b", "2026-10-01"), rec("a", "2026-10-01"), rec("c", "2026-09-01")], "2026-12-03");
  assert.deepEqual(stale.map((s) => s.id), ["c", "a", "b"]);
});

test("the report starts with the count and groups by service", () => {
  const stale = findStale(
    [rec("one", "2026-11-01", { services: ["entra", "intune"] }), rec("two", "2026-11-02", { services: ["intune"] })],
    "2026-12-03",
  );
  const text = report(stale, 5, "2026-12-03");
  assert.match(text.split("\n")[0], /^Stale records: 2 of 5 knowledge records past nextReview on 2026-12-03$/);
  assert.match(text, /entra:\n {2}one /);
  assert.match(text, /intune:\n {2}one .*\n {2}two /);
});

// Shows the real count in the preflight output (as a "# ..." line). Report only, so it never fails on a count.
test("the real knowledge records can be read and counted", (t) => {
  const dir = fileURLToPath(new URL("../content/kb/knowledge", import.meta.url));
  const records = readRecords(dir);
  const today = new Date().toISOString().slice(0, 10);
  const stale = findStale(records, today);
  t.diagnostic(`stale knowledge records: ${stale.length} of ${records.length}`);
  assert.ok(records.length > 0);
});
