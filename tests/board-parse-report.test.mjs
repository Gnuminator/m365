import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseReport, tryParseReport, FINDING_KINDS } from "../scripts/board/parse-report.mjs";

const fx = JSON.parse(readFileSync(new URL("./fixtures/board/reports.json", import.meta.url), "utf8"));

test("minutes variant with a non numeric changed lines value", () => {
  const r = parseReport(fx.minutesVariant);
  assert.equal(r.task, 270);
  assert.equal(r.result, "done");
  assert.equal(r.minutes, 12);
  assert.equal(r.pr, 275);
  assert.equal(r.changedLines, null);
  assert.equal(r.changedLinesRaw, "about 90");
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].kind, "question");
  assert.match(r.findings[0].proposed, /#106/);
});

test("findings: none gives an empty list", () => {
  const r = parseReport(fx.noneWithMinutes);
  assert.deepEqual(r.findings, []);
  assert.equal(r.changedLines, 129);
});

test("two findings keep kind, text, evidence and proposed", () => {
  const r = parseReport(fx.twoFindings);
  assert.deepEqual(r.findings.map((f) => f.kind), ["discovery", "risk"]);
  assert.equal(r.findings[1].evidence, 'audit file, section "What was checked"');
});

test("started and ended with a date and a space", () => {
  const r = parseReport(fx.spacedTimes);
  assert.equal(r.started, "2026-12-03 19:40Z");
  assert.equal(r.ended, "2026-12-03 19:42Z");
  assert.equal(r.findings[0].kind, "routine");
});

test("short times and none", () => {
  const r = parseReport(fx.shortTimesNone);
  assert.equal(r.started, "22:23Z");
  assert.equal(r.pr, 649);
  assert.deepEqual(r.findings, []);
});

test("the five kinds are exactly the planner list", () => {
  assert.deepEqual(FINDING_KINDS, ["routine", "discovery", "contradiction", "question", "risk"]);
});

test("a finding line may continue on the next line", () => {
  const body = "## Run report\nsession: s   task: #1   result: partial\nfindings:\n- kind: risk\n  text: first part\n    second part\n";
  assert.equal(parseReport(body).findings[0].text, "first part second part");
});

test("malformed reports give a clear error, not a crash", () => {
  const cases = [
    ["", /must start with/],
    ["hello", /must start with/],
    ["## Run report\nsession: s   task: #1   result: done\n", /no "findings:" line/],
    ["## Run report\nsession: s   task: #1   result: done\nfindings:\n", /no entries/],
    ["## Run report\nsession: s   task: #1   result: maybe\nfindings: none", /result must be one of/],
    ["## Run report\ntask: #1   result: done\nfindings: none", /missing "session:"/],
    ["## Run report\nsession: s   task: abc   result: done\nfindings: none", /task must be a number/],
    ["## Run report\nsession: s   task: #1   result: done\nfindings:\n- kind: bug\n  text: x\n", /kind must be one of/],
    ["## Run report\nsession: s   task: #1   result: done\nfindings:\n- kind: risk\n", /missing "text:"/],
    ["## Run report\nsession: s   task: #1   result: done\nfindings: lots", /must be "none"/],
    ["## Run report\nsession: s   task: #1   result: done\nfindings:\nrandom words\n", /cannot read this line/],
  ];
  for (const [body, re] of cases) {
    const r = tryParseReport(body);
    assert.equal(r.ok, false, body);
    assert.match(r.error, re);
  }
  assert.equal(tryParseReport(null).ok, false);
});
