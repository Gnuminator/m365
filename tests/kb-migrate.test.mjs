import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listRecordFiles, migrate, migrateRecord, versionOf } from "../scripts/kb/migrate.mjs";

const samples = fileURLToPath(new URL("../content/kb/samples", import.meta.url));
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

// Temp git repo holding a copy of the sample records, a fake migration 1 to 2 and a small validator.
function setup() {
  const root = mkdtempSync(join(tmpdir(), "kb-migrate-"));
  cpSync(samples, join(root, "content/kb"), { recursive: true });
  const migrations = join(root, "migrations");
  mkdirSync(migrations);
  writeFileSync(join(migrations, "001-to-002.mjs"), "export function up(r) { return { ...r, migratedFake: true }; }\n");
  writeFileSync(join(root, "validate.mjs"), [
    'import { readdirSync, readFileSync } from "node:fs";',
    'import { join } from "node:path";',
    "const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.json') ? [join(d, e.name)] : []);",
    "for (const f of walk('content/kb')) { const r = JSON.parse(readFileSync(f, 'utf8')); if (!/^[a-z-]+\\/\\d+$/.test(r.schema)) { console.error('bad schema in ' + f); process.exit(1); } }",
  ].join("\n"));
  git(root, "init", "-q");
  git(root, "-c", "user.name=t", "-c", "user.email=t@example.com", "add", "-A");
  git(root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "start");
  return { root, migrations, validator: "node validate.mjs" };
}

test("versionOf reads the number after the slash and refuses bad values", () => {
  assert.deepEqual(versionOf({ schema: "fact/1" }), { name: "fact", version: 1 });
  assert.throws(() => versionOf({ schema: "fact" }));
  assert.throws(() => versionOf({}));
});

test("a dry run reports every record and changes nothing", async () => {
  const s = setup();
  const res = await migrate({ to: 2, dryRun: true, cwd: s.root, migrationsDir: s.migrations, validator: s.validator });
  assert.equal(res.changed, listRecordFiles(join(s.root, "content/kb")).length);
  assert.ok(res.changed > 0);
  assert.equal(git(s.root, "status", "--porcelain").trim(), "");
});

test("a real run changes all records and the validator passes after", async () => {
  const s = setup();
  const res = await migrate({ to: 2, cwd: s.root, migrationsDir: s.migrations, validator: s.validator });
  const files = listRecordFiles(join(s.root, "content/kb"));
  assert.equal(res.changed, files.length);
  for (const f of files) {
    const r = JSON.parse(readFileSync(f, "utf8"));
    assert.equal(versionOf(r).version, 2);
    assert.equal(r.migratedFake, true);
  }
  // running again finds nothing left to do
  git(s.root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qam", "migrated");
  const again = await migrate({ to: 2, cwd: s.root, migrationsDir: s.migrations, validator: s.validator });
  assert.equal(again.changed, 0);
});

test("refuses when the tree is not clean", async () => {
  const s = setup();
  writeFileSync(join(s.root, "stray.txt"), "x");
  await assert.rejects(migrate({ to: 2, cwd: s.root, migrationsDir: s.migrations, validator: s.validator }), /not clean/);
});

test("refuses when the validator fails before", async () => {
  const s = setup();
  await assert.rejects(migrate({ to: 2, cwd: s.root, migrationsDir: s.migrations, validator: "node -e process.exit(1)" }), /validator fails before/);
});

test("a missing step is an error and nothing is written", async () => {
  const s = setup();
  await assert.rejects(migrate({ to: 3, cwd: s.root, migrationsDir: s.migrations, validator: s.validator }), /missing migration step 002-to-003/);
  assert.equal(git(s.root, "status", "--porcelain").trim(), "");
});

test("migrateRecord does not downgrade", async () => {
  const s = setup();
  const res = await migrateRecord({ schema: "fact/3" }, 2, s.migrations);
  assert.equal(res.steps, 0);
  assert.equal(res.record.schema, "fact/3");
});
