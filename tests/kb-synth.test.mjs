import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { synth } from "../scripts/kb/synth.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));

// Hash of every record file under outdir/kb, in sorted path order, names included.
function hashTree(outdir) {
  const h = createHash("sha256");
  for (const folder of ["pins", "facts", "knowledge"]) {
    const dir = join(outdir, "kb", folder);
    for (const name of readdirSync(dir).sort()) {
      h.update(`${folder}/${name}\n`);
      h.update(readFileSync(join(dir, name)));
    }
  }
  return h.digest("hex");
}

function withTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "kb-synth-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("200 records pass the Python validator", () => {
  withTemp((dir) => {
    const counts = synth(200, dir, 1);
    assert.equal(counts.facts + counts.knowledge, 200);
    const run = spawnSync("python3", [join(REPO, "content", "validate_kb.py"), dir], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /all 203 knowledge base records valid/);
  });
});

test("the same seed gives identical output, another seed does not", () => {
  withTemp((a) =>
    withTemp((b) =>
      withTemp((c) => {
        synth(200, a, 7);
        synth(200, b, 7);
        synth(200, c, 8);
        assert.equal(hashTree(a), hashTree(b));
        assert.notEqual(hashTree(a), hashTree(c));
      }),
    ),
  );
});

test("the mix has facts and knowledge records, and no dashes", () => {
  withTemp((dir) => {
    const counts = synth(500, dir, 3);
    assert.ok(counts.knowledge > 0 && counts.facts > counts.knowledge);
    for (const folder of ["pins", "facts", "knowledge"]) {
      for (const name of readdirSync(join(dir, "kb", folder))) {
        const text = readFileSync(join(dir, "kb", folder, name), "utf8");
        assert.ok(!text.includes(String.fromCharCode(0x2014)) && !text.includes(String.fromCharCode(0x2013)), name);
      }
    }
  });
});

test("refuses an output folder inside the repo and bad numbers", () => {
  assert.throws(() => synth(10, join(REPO, "content", "kb", "synth-out"), 1), /outside the repo/);
  assert.throws(() => synth(0, tmpdir(), 1), /whole number/);
  assert.throws(() => synth(10, tmpdir(), 1.5), /whole number/);
});
