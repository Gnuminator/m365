// Tests for scripts/board/stuck.mjs with fixture JSON, no network and no gh.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findStuck, formatStuck, collect } from "../scripts/board/stuck.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/board/${name}.json`, import.meta.url), "utf8"));
const prs = load("prs");
const issues = load("issues");
const commentsByNumber = load("comments");
const NOW = Date.parse("2026-12-03T22:00:00Z");

test("finds idle PRs, stale reviews and stale claims, oldest first", () => {
  const rows = findStuck({ prs, issues, commentsByNumber, now: NOW });
  assert.deepEqual(
    rows.map((r) => [r.kind, r.number, r.ageHours]),
    [
      ["idle-pr", 703, 21],
      ["idle-pr", 701, 17],
      ["stale-claim", 801, 5],
      ["stale-review", 702, 2],
    ]
  );
});

test("a comment counts as activity: PR 703 was last updated 36 hours ago but commented 21 hours ago", () => {
  const rows = findStuck({ prs, issues: [], commentsByNumber, now: NOW });
  assert.equal(rows.find((r) => r.number === 703).ageHours, 21);
});

test("a short sha in the review comment matches the head sha, so 703 has no stale review", () => {
  const rows = findStuck({ prs, issues: [], commentsByNumber, now: NOW });
  assert.ok(!rows.some((r) => r.kind === "stale-review" && r.number === 703));
});

test("a not yet review is a hand back, not a stale review", () => {
  const one = [{ number: 9, title: "x", draft: false, updated_at: "2026-12-03T21:59:00Z", head: { sha: "f".repeat(40) } }];
  const comments = { 9: [{ created_at: "2026-12-03T21:00:00Z", body: "Review by r: not yet at " + "a".repeat(40) + ". Findings: one." }] };
  assert.deepEqual(findStuck({ prs: one, issues: [], commentsByNumber: comments, now: NOW }), []);
});

test("thresholds are flags: a 24 hour idle limit hides both idle PRs, a 6 hour claim limit hides the claim", () => {
  const rows = findStuck({ prs, issues, commentsByNumber, now: NOW, idleHours: 24, staleHours: 6 });
  assert.deepEqual(rows.map((r) => r.kind), ["stale-review"]);
});

test("items that are pull requests are not counted as claims", () => {
  const rows = findStuck({ prs: [], issues, commentsByNumber: {}, now: NOW });
  assert.ok(!rows.some((r) => r.number === 803));
});

test("epics and areas marked in progress are not claims", () => {
  const rows = findStuck({
    prs: [],
    issues: [
      { number: 1, title: "Epic: big thing", updated_at: "2026-12-01T00:00:00Z", assignees: [] },
      { number: 2, title: "Area: part", updated_at: "2026-12-01T00:00:00Z", assignees: [] },
    ],
    now: NOW,
  });
  assert.deepEqual(rows, []);
});

test("a draft is marked in the detail", () => {
  const rows = findStuck({ prs, issues: [], commentsByNumber, now: NOW });
  assert.match(rows.find((r) => r.number === 703).detail, /^draft, /);
});

test("formatStuck prints one line per finding and says so when nothing is stuck", () => {
  const rows = findStuck({ prs, issues, commentsByNumber, now: NOW });
  const lines = formatStuck(rows).split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^idle-pr\s+#703\s+21 h\s+draft, Add draft thing$/);
  assert.match(lines[2], /^stale-claim\s+#801\s+5 h\s+Gnuminator, Task: old claim$/);
  assert.equal(formatStuck([]), "Nothing stuck.");
});

test("collect asks for open PRs, in progress issues and each PR's comments", () => {
  const asked = [];
  const fake = (path) => {
    asked.push(path);
    if (path.startsWith("pulls?")) return prs;
    if (path.startsWith("issues?")) return issues;
    const n = /issues\/(\d+)\/comments/.exec(path)[1];
    return commentsByNumber[n];
  };
  const data = collect("o/r", fake);
  assert.equal(data.prs.length, 4);
  assert.ok(asked.some((p) => p.includes("labels=status:in-progress")));
  assert.equal(asked.filter((p) => p.includes("/comments")).length, 4);
});
