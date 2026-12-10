// A handover file (handover/<task number>.md) may live on a draft PR branch so a stopped worker can be
// continued, but it must never reach main. This test fails when a handover/ folder holds anything
// except .gitkeep and the branch is main. See docs/runbooks/handover.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// entries: names found in handover/. Returns a list of problem strings (empty when fine).
export function handoverProblems(branch, entries) {
  const files = entries.filter((n) => n !== ".gitkeep");
  if (branch !== "main" || files.length === 0) return [];
  return files.map((n) => `handover/${n} is on main: delete it, a handover belongs on the PR branch only`);
}

function currentBranch() {
  // CI sets GITHUB_REF_NAME ("main" on a push to main, "<n>/merge" on a pull request check).
  if (process.env.GITHUB_REF_NAME) return process.env.GITHUB_REF_NAME;
  try {
    return execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

test("the real tree has no handover file on main", () => {
  const dir = fileURLToPath(new URL("../handover", import.meta.url));
  const entries = existsSync(dir) ? readdirSync(dir) : [];
  assert.deepEqual(handoverProblems(currentBranch(), entries), []);
});

test("a handover file on main fails", () => {
  const p = handoverProblems("main", ["601.md"]);
  assert.equal(p.length, 1);
  assert.match(p[0], /handover\/601\.md is on main/);
});

test("a handover file on a feature branch passes", () => {
  assert.deepEqual(handoverProblems("claude/task-601", ["601.md"]), []);
});

test("a pull request merge ref passes", () => {
  assert.deepEqual(handoverProblems("682/merge", ["601.md"]), []);
});

test("an empty handover folder and a .gitkeep pass on main", () => {
  assert.deepEqual(handoverProblems("main", []), []);
  assert.deepEqual(handoverProblems("main", [".gitkeep"]), []);
});

test("an unknown branch (detached head) passes", () => {
  assert.deepEqual(handoverProblems("", ["601.md"]), []);
});
