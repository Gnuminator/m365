import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditedMap, auditQueue, format, loadAudits, loadRecords } from "../scripts/kb/audit-queue.mjs";

const rec = (ref, over = {}) => ({ ref, services: ["entra"], trust: { label: "unverified" }, updated: "2026-12-01", ...over });
const ledger = (date, ...refs) => ({ schema: "audit/1", type: "audit", id: `a-${date}`, date, records: refs.map((record) => ({ record, judgment: "ok" })) });

test("the latest audit date wins for a record audited twice", () => {
  const m = auditedMap([ledger("2026-11-01", "knowledge/a"), ledger("2026-12-02", "knowledge/a", "knowledge/b")]);
  assert.equal(m.get("knowledge/a"), "2026-12-02");
  assert.equal(m.get("knowledge/b"), "2026-12-02");
});

test("unaudited records are counted by service and trust label, with the oldest age", () => {
  const records = [
    rec("knowledge/a"),
    rec("knowledge/b", { updated: "2026-11-21" }),
    rec("knowledge/c", { trust: { label: "checked-against-docs" } }),
    rec("knowledge/d", { services: ["intune", "entra"] }),
    rec("knowledge/done"),
  ];
  const q = auditQueue(records, [ledger("2026-12-02", "knowledge/done")], "2026-12-04");
  assert.equal(q.total, 5);
  assert.equal(q.audited, 1);
  assert.equal(q.unaudited.length, 4);
  const row = (service, label) => q.table.find((g) => g.service === service && g.label === label);
  assert.deepEqual(row("entra", "unverified"), { service: "entra", label: "unverified", count: 3, oldest: 13 });
  assert.equal(row("entra", "checked-against-docs").count, 1);
  assert.equal(row("intune", "unverified").count, 1); // a record with two services counts under both
});

test("an audited record changed after the audit date is reported, an unchanged or same day one is not", () => {
  const records = [
    rec("knowledge/fixed", { lastChanged: "2026-12-03T10:00:00+00:00" }),
    rec("knowledge/same", { lastChanged: "2026-12-02T23:00:00+00:00" }),
    rec("knowledge/old", { lastChanged: "2026-11-30T10:00:00+00:00" }),
    rec("knowledge/nodate"),
  ];
  const q = auditQueue(records, [ledger("2026-12-02", "knowledge/fixed", "knowledge/same", "knowledge/old", "knowledge/nodate")], "2026-12-04");
  assert.deepEqual(q.changedSince, [{ ref: "knowledge/fixed", audited: "2026-12-02", changed: "2026-12-03" }]);
  assert.equal(q.unaudited.length, 0);
});

test("records without a trust label or services still show up", () => {
  const q = auditQueue([{ ref: "fact/x", created: "2026-12-04" }], [], "2026-12-04");
  assert.deepEqual(q.table, [{ service: "none", label: "none", count: 1, oldest: 0 }]);
});

test("an empty queue prints a clear line", () => {
  const out = format(auditQueue([], [], "2026-12-04"));
  assert.match(out, /Records: 0, audited: 0, unaudited: 0/);
  assert.match(out, /\(none\)/);
});

test("loading reads the record folders and the audit ledgers from disk", () => {
  const root = mkdtempSync(join(tmpdir(), "audit-queue-"));
  for (const d of ["knowledge", "facts", "events"]) mkdirSync(join(root, "content", "kb", d), { recursive: true });
  mkdirSync(join(root, "content", "audits"), { recursive: true });
  writeFileSync(join(root, "content", "kb", "knowledge", "k1.json"), JSON.stringify({ id: "k1", services: ["entra"], trust: { label: "unverified" }, updated: "2026-12-01" }));
  writeFileSync(join(root, "content", "kb", "facts", "f1.json"), JSON.stringify({ id: "f1", services: ["graph"], created: "2026-12-01" }));
  writeFileSync(join(root, "content", "audits", "a.json"), JSON.stringify(ledger("2026-12-02", "knowledge/k1")));
  const q = auditQueue(loadRecords(root), loadAudits(root), "2026-12-04");
  assert.deepEqual(q.unaudited.map((u) => u.ref), ["fact/f1"]);
  assert.equal(q.audited, 1);
});
