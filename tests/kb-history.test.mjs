import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findRecord, format, history } from "../scripts/kb/history.mjs";

// A temp git repo with one knowledge record committed three times: created, claim changed, caveat changed.
function makeRepo() {
  const repo = mkdtempSync(join(tmpdir(), "kb-history-"));
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=Tester", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8" });
  git("init", "-q");
  mkdirSync(join(repo, "content/kb/knowledge"), { recursive: true });
  const file = join(repo, "content/kb/knowledge/sample-record.json");
  const write = (rec) => writeFileSync(file, JSON.stringify(rec, null, 2) + "\n");
  const commit = (msg, date) => {
    git("add", "-A");
    execFileSync("git", ["-C", repo, "-c", "user.name=Tester", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", msg], {
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
  };
  write({ id: "sample-record", claim: "First wording.", caveat: "One." });
  commit("create", "2026-12-01T10:00:00Z");
  write({ id: "sample-record", claim: "Second wording.", caveat: "One." });
  commit("change claim", "2026-12-02T10:00:00Z");
  write({ id: "sample-record", claim: "Second wording.", caveat: "Two." });
  commit("change caveat", "2026-12-03T10:00:00Z");
  return repo;
}

test("lists the three commits newest first with the claim before and after", () => {
  const repo = makeRepo();
  try {
    const h = history(repo, "sample-record");
    assert.equal(h.length, 3);
    assert.deepEqual(h.map((e) => e.changed), [false, true, true]);
    assert.equal(h[0].after, "Second wording.");
    assert.equal(h[1].before, "First wording.");
    assert.equal(h[1].after, "Second wording.");
    assert.equal(h[2].before, null);
    assert.equal(h[2].after, "First wording.");
    assert.equal(h[1].author, "Tester");
    assert.match(h[1].date, /^2026-12-02T10:00:00/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("printed output names the dates and the changed claim text", () => {
  const repo = makeRepo();
  try {
    const text = format(history(repo, "sample-record"), "sample-record");
    assert.match(text, /History of sample-record: 3 commits, newest first/);
    assert.match(text, /claim was: First wording\./);
    assert.match(text, /claim now: Second wording\./);
    assert.match(text, /claim added: First wording\./);
    assert.match(text, /claim unchanged/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("unknown id and bad id fail with a clear message", () => {
  const repo = makeRepo();
  try {
    assert.equal(findRecord(repo, "nope"), null);
    assert.throws(() => history(repo, "nope"), /record not found/);
    assert.throws(() => findRecord(repo, "../etc/passwd"), /not a record id/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("command line works on a real record of this repository", () => {
  const script = fileURLToPath(new URL("../scripts/kb/history.mjs", import.meta.url));
  const out = execFileSync("node", [script, "ca-compliant-device-supported-platforms"], { encoding: "utf8" });
  assert.match(out, /^History of ca-compliant-device-supported-platforms: [1-9]/);
});
