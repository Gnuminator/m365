// Moves every knowledge base record to schema version N, one step at a time.
// A record's version is the number in its `schema` field ("fact/1"), see decision 0005.
// Step files live in scripts/kb/migrations/ and are named 001-to-002.mjs (from, to). Each exports up(record)
// and returns the changed record (or changes it in place). The runner sets the new `schema` value itself.
// Usage: node scripts/kb/migrate.mjs --to N [--dry-run]
// Rules: the git tree must be clean first, the validator runs before and after, a dry run changes nothing.
// Records already at version N or higher are left alone (no downgrades).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pad = (n) => String(n).padStart(3, "0");

export function versionOf(record) {
  const m = /^([a-z][a-z-]*)\/(\d+)$/.exec(record?.schema ?? "");
  if (!m) throw new Error(`record has no valid schema field: ${JSON.stringify(record?.schema)}`);
  return { name: m[1], version: Number(m[2]) };
}

// Every .json file below dir, sorted, as absolute paths.
export function listRecordFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...listRecordFiles(p));
    else if (e.name.endsWith(".json")) out.push(p);
  }
  return out;
}

// Applies the steps from the record's version up to `to`. Returns { record, from, steps }.
export async function migrateRecord(record, to, migrationsDir) {
  const { name, version: from } = versionOf(record);
  let current = structuredClone(record);
  for (let v = from; v < to; v++) {
    const file = join(migrationsDir, `${pad(v)}-to-${pad(v + 1)}.mjs`);
    if (!existsSync(file)) throw new Error(`missing migration step ${pad(v)}-to-${pad(v + 1)} for ${name}`);
    const mod = await import(pathToFileURL(file).href);
    if (typeof mod.up !== "function") throw new Error(`${file} does not export up(record)`);
    current = mod.up(current) ?? current;
    current.schema = `${name}/${v + 1}`;
  }
  return { record: current, from, steps: Math.max(0, to - from) };
}

export function treeIsClean(cwd) {
  const out = execFileSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8" });
  return out.trim() === "";
}

function runValidator(command, cwd) {
  const r = spawnSync(command, { cwd, shell: true, encoding: "utf8" });
  return { ok: r.status === 0, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

// options: { to, dryRun, cwd, kbDir, migrationsDir, validator }. Returns { changed, files, log } or throws.
export async function migrate(opts) {
  const cwd = resolve(opts.cwd ?? ".");
  const kbDir = resolve(cwd, opts.kbDir ?? "content/kb");
  const migrationsDir = resolve(opts.migrationsDir ?? join(fileURLToPath(new URL(".", import.meta.url)), "migrations"));
  const validator = opts.validator ?? "python3 content/validate_kb.py";
  const to = opts.to;
  if (!Number.isInteger(to) || to < 1) throw new Error("--to must be a whole number, 1 or more");
  if (!treeIsClean(cwd)) throw new Error("refusing to run: git status is not clean, commit or stash first");
  const before = runValidator(validator, cwd);
  if (!before.ok) throw new Error(`refusing to run: validator fails before migrating\n${before.output}`);

  const log = [];
  let changed = 0;
  const writes = [];
  for (const file of listRecordFiles(kbDir)) {
    const record = JSON.parse(readFileSync(file, "utf8"));
    const res = await migrateRecord(record, to, migrationsDir);
    if (res.steps > 0) {
      changed++;
      log.push(`${opts.dryRun ? "would migrate" : "migrate"} ${file.slice(cwd.length + 1)}: ${versionOf(record).name}/${res.from} to ${to}`);
      writes.push([file, res.record]);
    }
  }
  if (!opts.dryRun) {
    for (const [file, rec] of writes) writeFileSync(file, `${JSON.stringify(rec, null, 2)}\n`);
    const after = runValidator(validator, cwd);
    if (!after.ok) throw new Error(`validator fails after migrating, review with git diff or git checkout .\n${after.output}`);
  }
  return { changed, files: writes.length, log };
}

function parseArgs(argv) {
  const o = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dry-run") o.dryRun = true;
    else if (argv[i] === "--to") o.to = Number(argv[++i]);
    else if (argv[i] === "--validator") o.validator = argv[++i];
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  return o;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const res = await migrate(parseArgs(process.argv.slice(2)));
    for (const l of res.log) console.log(l);
    console.log(`${res.changed} record(s) ${parseArgs(process.argv.slice(2)).dryRun ? "would change" : "changed"}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
