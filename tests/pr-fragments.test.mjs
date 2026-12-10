// Record PRs add only NEW files, so they never conflict. Proof with real git merges, plus the readers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { effectiveScope, fragmentPaths, defaultScopeDir } from "../scripts/kb/pin-scope.mjs";

const git = (cwd, ...args) =>
  execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

function put(root, path, text) {
  const full = join(root, path);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, text);
}

function baseRepo() {
  const root = mkdtempSync(join(tmpdir(), "pr-fragments-"));
  git(root, "init", "-q", "-b", "main");
  put(root, "docs/design/tenant-evidence-allow.txt", "# reviewed\nold.json email-address\n");
  put(root, "content/kb/pins/p.json", JSON.stringify({ id: "p", pathScope: ["docs/one"] }, null, 2) + "\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  return root;
}

function prBranch(root, name, edit) {
  git(root, "checkout", "-q", "-b", name, "main");
  edit();
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", name);
  git(root, "checkout", "-q", "main");
}

test("two fragment PRs merge in any order with no conflict", () => {
  const root = baseRepo();
  for (const n of ["a", "b"]) {
    prBranch(root, `pr-${n}`, () => {
      put(root, `docs/design/tenant-evidence-allow.d/pr-${n}.txt`, `content/kb/knowledge/${n}.json email-address\n`);
      put(root, `content/kb-pin-scope/p/pr-${n}.txt`, `docs/${n}-new\n`);
      put(root, `content/kb/knowledge/${n}.json`, "{}\n");
    });
  }
  git(root, "merge", "-q", "--no-edit", "pr-a");
  git(root, "merge", "-q", "--no-edit", "pr-b");
  const scope = effectiveScope({ id: "p", pathScope: ["docs/one"] }, join(root, "content/kb-pin-scope"));
  assert.deepEqual(scope, ["docs/one", "docs/a-new", "docs/b-new"]);
});

test("control: editing the shared files in two PRs does conflict (the old design)", () => {
  const root = baseRepo();
  for (const n of ["a", "b"]) {
    prBranch(root, `pr-${n}`, () => {
      const f = join(root, "docs/design/tenant-evidence-allow.txt");
      writeFileSync(f, readFileSync(f, "utf8") + `${n}.json email-address\n`);
    });
  }
  git(root, "merge", "-q", "--no-edit", "pr-a");
  assert.throws(() => git(root, "merge", "-q", "--no-edit", "pr-b"));
});

test("fragmentPaths skips comments, blank lines and odd file names, and a missing folder is empty", () => {
  const root = mkdtempSync(join(tmpdir(), "pr-fragments-"));
  put(root, "scope/p/one.txt", "# why\n\n docs/x \ndocs/y\n");
  put(root, "scope/p/notes.md", "ignored/path\n");
  assert.deepEqual(fragmentPaths(join(root, "scope"), "p"), ["docs/x", "docs/y"]);
  assert.deepEqual(fragmentPaths(join(root, "scope"), "other"), []);
  assert.deepEqual(fragmentPaths(join(root, "nope"), "p"), []);
  assert.deepEqual(fragmentPaths(join(root, "scope"), "../p"), []);
});

test("effectiveScope has no repeats, and the default folder sits next to content/kb", () => {
  const root = mkdtempSync(join(tmpdir(), "pr-fragments-"));
  put(root, "scope/p/one.txt", "docs/one\ndocs/two\n");
  assert.deepEqual(effectiveScope({ id: "p", pathScope: ["docs/one"] }, join(root, "scope")), ["docs/one", "docs/two"]);
  assert.equal(defaultScopeDir("content/kb/pins"), "content/kb-pin-scope");
});
