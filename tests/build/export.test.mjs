// Tests for scripts/build/export.mjs (task #360). The repo's own records are used for the
// determinism, count and speed checks, and small temporary trees for the edge cases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBundle, bundleText, sortKeys } from "../../scripts/build/export.mjs";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const SCRIPT = join(ROOT, "scripts", "build", "export.mjs");

function makeTree(files) {
  const root = mkdtempSync(join(tmpdir(), "kb-export-"));
  for (const [path, body] of Object.entries(files)) {
    const full = join(root, "content", "kb", path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, typeof body === "string" ? body : JSON.stringify(body));
  }
  return root;
}

test("two runs give identical bytes", () => {
  assert.equal(bundleText(ROOT), bundleText(ROOT));
});

test("the command line writes the same bytes as the function, twice", () => {
  const dir = mkdtempSync(join(tmpdir(), "kb-out-"));
  const a = join(dir, "a", "kb.json");
  const b = join(dir, "b", "kb.json");
  execFileSync("node", [SCRIPT, "--out", a], { stdio: "pipe" });
  execFileSync("node", [SCRIPT, "--out", b], { stdio: "pipe" });
  assert.deepEqual(readFileSync(a), readFileSync(b));
  assert.equal(readFileSync(a, "utf8"), bundleText(ROOT));
});

test("manifest counts match the validator's count", () => {
  const { manifest } = buildBundle(ROOT);
  let out;
  try {
    out = execFileSync("python3", ["-I", join(ROOT, "content", "validate_kb.py")], { encoding: "utf8", cwd: ROOT });
  } catch (err) {
    if (err.code === "ENOENT") return; // no python3 here: preflight and CI have it
    throw err;
  }
  const m = /all (\d+) knowledge base records valid/.exec(out);
  assert.ok(m, out);
  // The validator counts example records too. The bundle leaves them out and reports how many.
  // Knowledge records on old frozen pages are held back (decision 0029) and reported as heldBack.
  assert.equal(manifest.counts.total + manifest.counts.samplesExcluded + manifest.counts.heldBack, Number(m[1]));
  const byTypeSum = Object.values(manifest.counts.byType).reduce((x, y) => x + y, 0);
  assert.equal(byTypeSum, manifest.counts.total);
});

test("records are sorted by type and id, keys are sorted, no sample records", () => {
  const { records } = buildBundle(ROOT);
  const keys = records.map((r) => `${r.type}/${r.id}`);
  assert.deepEqual(keys, [...keys].sort());
  for (const r of records) {
    assert.ok(!("sample" in r), `${r.id} is a sample`);
    assert.deepEqual(Object.keys(r), Object.keys(r).slice().sort());
  }
});

test("the hash covers the records only and matches them", () => {
  const { manifest, records } = buildBundle(ROOT);
  assert.equal(manifest.contentSha256, createHash("sha256").update(JSON.stringify(records)).digest("hex"));
  assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(JSON.stringify(manifest)), "manifest must hold no timestamp");
});

test("manifest lists schema versions and one entry per source pin", () => {
  const { manifest, records } = buildBundle(ROOT);
  const pins = records.filter((r) => r.type === "source-pin");
  assert.equal(manifest.sourcePins.length, pins.length);
  // Live-capture pins carry no commit; every repo pin must have a full 40 character one.
  const repoPinIds = new Set(pins.filter((r) => r.pinKind !== "live-capture").map((r) => r.id));
  assert.ok(manifest.sourcePins.every((p) => (repoPinIds.has(p.id) ? /^[0-9a-f]{40}$/.test(p.commit) : p.commit === undefined)));
  const total = Object.values(manifest.schemaVersions).reduce((x, y) => x + y, 0);
  assert.equal(total, manifest.counts.total);
});

test("the export takes under 10 seconds on the sample set", () => {
  const start = Date.now();
  bundleText(ROOT);
  assert.ok(Date.now() - start < 10000);
});

test("file order on disk does not change the output; key order in the file does not either", () => {
  const rec = (id, extra = {}) => ({ schema: "fact/1", type: "fact", id, ...extra });
  const a = makeTree({ "facts/b.json": rec("b", { z: 1, a: { y: 1, x: 2 } }), "facts/a.json": rec("a") });
  const b = makeTree({ "facts/a.json": rec("a"), "facts/b.json": { a: { x: 2, y: 1 }, z: 1, id: "b", type: "fact", schema: "fact/1" } });
  assert.equal(bundleText(a), bundleText(b));
  assert.deepEqual(buildBundle(a).records.map((r) => r.id), ["a", "b"]);
});

test("samples are counted but not exported", () => {
  const root = makeTree({
    "facts/a.json": { schema: "fact/1", type: "fact", id: "a" },
    "samples/facts/s.json": { schema: "fact/1", type: "fact", id: "s", sample: true },
  });
  const { manifest, records } = buildBundle(root);
  assert.equal(records.length, 1);
  assert.equal(manifest.counts.samplesExcluded, 1);
});

test("knowledge records with no fresh baselines pin or retired are held back and counted", () => {
  const k = (id, pin, status = "draft") => ({ schema: "knowledge/1", type: "knowledge", id, status, sources: [{ pin, path: "x.md" }] });
  const root = makeTree({
    "knowledge/fresh.json": k("fresh", "m365-baselines-6c13c412"),
    "knowledge/mixed.json": { ...k("mixed", "memdocs-4b5429df"), sources: [{ pin: "memdocs-4b5429df" }, { pin: "m365-baselines-6c13c412" }] },
    "knowledge/frozen.json": k("frozen", "memdocs-4b5429df"),
    "knowledge/nosrc.json": { schema: "knowledge/1", type: "knowledge", id: "nosrc", status: "draft" },
    "knowledge/gone.json": k("gone", "m365-baselines-6c13c412", "retired"),
    "facts/f.json": { schema: "fact/1", type: "fact", id: "f", sources: [] },
  });
  const { manifest, records } = buildBundle(root);
  assert.deepEqual(records.map((r) => r.id), ["f", "fresh", "mixed"]);
  assert.equal(manifest.counts.heldBack, 3);
  assert.equal(manifest.counts.total, 3);
  assert.equal(manifest.counts.byType.knowledge, 2);
});

test("an empty tree gives an empty bundle", () => {
  const root = mkdtempSync(join(tmpdir(), "kb-empty-"));
  const { manifest, records } = buildBundle(root);
  assert.deepEqual(records, []);
  assert.equal(manifest.counts.total, 0);
});

test("refuses bad JSON, a wrong type and an id that does not match the file name", () => {
  assert.throws(() => buildBundle(makeTree({ "facts/a.json": "{nope" })), /not valid JSON/);
  assert.throws(() => buildBundle(makeTree({ "facts/a.json": { type: "knowledge", id: "a" } })), /folder says fact/);
  assert.throws(() => buildBundle(makeTree({ "facts/a.json": { type: "fact", id: "other" } })), /does not match the file name/);
});

test("sortKeys leaves array order alone", () => {
  assert.deepEqual(sortKeys({ b: [3, 1, { d: 1, c: 2 }], a: 1 }), { a: 1, b: [3, 1, { c: 2, d: 1 }] });
});

test("dist is ignored by git, so the bundle is never committed", () => {
  assert.ok(existsSync(join(ROOT, ".gitignore")));
  assert.match(readFileSync(join(ROOT, ".gitignore"), "utf8"), /^dist$/m);
});
