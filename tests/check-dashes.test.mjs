import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const SCRIPT = new URL("../scripts/check-dashes.sh", import.meta.url).pathname;
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);

function check(files) {
  const root = mkdtempSync(join(tmpdir(), "dashes-"));
  for (const [path, data] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), data);
  }
  const r = spawnSync("sh", [SCRIPT, root], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

test("a clean tree passes", () => {
  assert.equal(check({ "a.md": "plain - words\n" }).code, 0);
});

test("an em dash and an en dash both fail", () => {
  assert.equal(check({ "a.md": `x ${EM} y\n` }).code, 1);
  assert.equal(check({ "b.md": `x ${EN} y\n` }).code, 1);
});

test("a file with a NUL byte is still checked", () => {
  const data = Buffer.concat([Buffer.from([0]), Buffer.from(`x ${EM} y\n`)]);
  const r = check({ "bin.dat": data });
  assert.equal(r.code, 1);
  assert.match(r.out, /bin\.dat/);
});

test("only content/validate.py is exempt, a same name file elsewhere is not", () => {
  assert.equal(check({ "content/validate.py": `x ${EM} y\n` }).code, 0);
  assert.equal(check({ "other/validate.py": `x ${EM} y\n` }).code, 1);
  assert.equal(check({ "LICENSE": `x ${EM} y\n` }).code, 1);
  assert.equal(check({ "scripts/preflight.sh": `x ${EM} y\n` }).code, 1);
});
