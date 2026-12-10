import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkDecisions, readDecisionsDir } from "../scripts/check-decisions.mjs";

const doc = (status = "DECIDED on 2026-12-03") => `# 0001: Title\n\nStatus: ${status}\n`;
const good = [
  { name: "0001-a.md", text: doc() },
  { name: "0002-b.md", text: doc("PROPOSED") },
  { name: "TEMPLATE.md", text: "no status here" },
];

test("the real decisions directory passes", () => {
  const dir = fileURLToPath(new URL("../docs/decisions", import.meta.url));
  assert.deepEqual(checkDecisions(readDecisionsDir(dir)), []);
});

test("a clean set passes and TEMPLATE.md is ignored", () => {
  assert.deepEqual(checkDecisions(good), []);
});

test("a duplicate number fails", () => {
  const p = checkDecisions([...good, { name: "0002-c.md", text: doc() }]);
  assert.equal(p.length, 1);
  assert.match(p[0], /0002 is used twice/);
});

test("a missing Status line fails", () => {
  const p = checkDecisions([...good, { name: "0003-c.md", text: "# 0003: x\n\nNo status.\n" }]);
  assert.match(p.join("\n"), /0003-c\.md: no "Status:" line/);
});

test("an unknown Status word fails", () => {
  const p = checkDecisions([...good, { name: "0003-c.md", text: doc("the owner decided") }]);
  assert.match(p.join("\n"), /0003-c\.md: Status must start with/);
});

test("a gap fails unless the number is reserved", () => {
  const p = checkDecisions([...good, { name: "0004-c.md", text: doc() }]);
  assert.match(p.join("\n"), /number 0003 is missing/);
});

test("a bad file name fails", () => {
  const p = checkDecisions([...good, { name: "Decision three.md", text: doc() }]);
  assert.match(p.join("\n"), /file name must look like/);
});
