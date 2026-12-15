// Runs the Python unit tests of the free search layer (scripts/search). No network, no packages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("search layer python tests pass", () => {
  const r = spawnSync("python3", ["-W", "error", "-I", "-m", "unittest", "discover", "-s", "scripts/search", "-p", "test_*.py"], {
    encoding: "utf8",
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
