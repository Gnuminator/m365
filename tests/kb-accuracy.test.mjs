import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { computeAccuracy, describeRate, formatReport, readLedgers, PERCENT_MIN, WARN_BELOW } from "../scripts/kb/accuracy.mjs";

const dir = fileURLToPath(new URL("./fixtures/kb/audits", import.meta.url));

// Records r01 to r10 by extractor "ext-one" in entra, r11 to r13 by "ext-two" in intune, r13 also in entra.
const records = {
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [`knowledge/r${String(i + 1).padStart(2, "0")}`, { authors: [{ ref: "ext-one" }], services: ["entra"] }]),
  ),
  "knowledge/r11": { authors: [{ ref: "ext-two" }], services: ["intune"] },
  "knowledge/r12": { authors: [{ ref: "ext-two" }], services: ["intune"] },
  "knowledge/r13": { authors: [{ ref: "ext-two" }], services: ["intune", "entra"] },
};
const lookup = (ref) => records[ref] ?? null;

test("the rules from the audit procedure are the constants used", () => {
  assert.equal(PERCENT_MIN, 10);
  assert.equal(WARN_BELOW, 20);
});

test("fixture ledgers are counted per extractor, service and auditor", () => {
  const r = computeAccuracy(readLedgers(dir), lookup);
  assert.equal(r.audits, 2);
  assert.equal(r.latestAudit, "2026-12-02");
  const by = (list, key) => list.find((x) => x.key === key);
  // ext-one: 10 audited, 1 wrong, 1 misleading, 2 minor (minor and overstated label), 6 ok.
  assert.deepEqual(by(r.extractor, "ext-one"), { key: "ext-one", audited: 10, wrong: 1, misleading: 1, unsupported: 0, minor: 2, unreadable: 0, ok: 6 });
  // ext-two: r11 unsupported, r12 cannot-verify (unreadable, not audited), r13 ok.
  assert.deepEqual(by(r.extractor, "ext-two"), { key: "ext-two", audited: 2, wrong: 0, misleading: 0, unsupported: 1, minor: 0, unreadable: 1, ok: 1 });
  // A record not found anywhere is kept under "unknown", never dropped.
  assert.deepEqual(by(r.extractor, "unknown"), { key: "unknown", audited: 1, wrong: 0, misleading: 0, unsupported: 0, minor: 0, unreadable: 0, ok: 1 });
  // r13 counts once under each of its services.
  assert.equal(by(r.service, "entra").audited, 11);
  assert.equal(by(r.service, "intune").audited, 2);
  assert.equal(by(r.auditor, "auditor-one").audited, 10);
  assert.equal(by(r.auditor, "auditor-two").unreadable, 1);
  assert.equal(r.total.audited, 13);
  assert.equal(r.total.unreadable, 1);
});

test("groups come out sorted", () => {
  const r = computeAccuracy(readLedgers(dir), lookup);
  for (const list of [r.extractor, r.service, r.auditor]) {
    const keys = list.map((x) => x.key);
    assert.deepEqual(keys, [...keys].sort());
  }
});

test("percent only from 10 audited records, count only below", () => {
  assert.equal(describeRate(2, 9), "2 of 9 audited, count only");
  assert.equal(describeRate(2, 10), "2 of 10 audited, 20 percent");
  assert.equal(describeRate(0, 0), "0 of 0 audited, count only");
});

test("report is dated and warns on samples under 20, naming both rules", () => {
  const text = formatReport(computeAccuracy(readLedgers(dir), lookup), "2026-12-04");
  assert.match(text, /^Accuracy report, 2026-12-04/);
  assert.match(text, /a percent is shown only from 10 audited records, a warning is printed under 20/);
  assert.match(text, /ext-one {2}WARNING: sample of 10, under 20/);
  assert.match(text, /wrong rate: 2 of 10 audited, 20 percent; minor rate: 2 of 10 audited, 20 percent/);
  assert.match(text, /wrong rate: 1 of 2 audited, count only/);
  assert.match(text, /unreadable is never counted as correct/);
});

test("unknown judgment fails loudly", () => {
  const bad = [{ auditor: { ref: "x" }, date: "2026-12-01", records: [{ record: "knowledge/a", judgment: "fine" }] }];
  assert.throws(() => computeAccuracy(bad, lookup), /unknown judgment/);
});

test("command line prints the same report twice and reads the real ledger", () => {
  const script = fileURLToPath(new URL("../scripts/kb/accuracy.mjs", import.meta.url));
  const run = () => execFileSync("node", [script, "--audits", dir, "--records", dir, "--date", "2026-12-04"], { encoding: "utf8" });
  assert.equal(run(), run());
  const real = execFileSync("node", [script, "--date", "2026-12-04"], { encoding: "utf8" });
  assert.match(real, /Audits read: [1-9]/);
});
