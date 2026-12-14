// Exports every knowledge base record as one deterministic JSON bundle: dist/kb.json.
// The site, the search index, the MCP server and the backup all read this one file.
// Usage: node scripts/build/export.mjs [--root <repo dir>] [--out <file>]   (default out: dist/kb.json)
//
// Rules (task #360):
// - Records come from content/kb/{pins,facts,knowledge,events}/*.json. Example records under
//   content/kb/samples/ are not exported, only counted in the manifest.
// - Records are sorted by "type/id". Object keys are sorted at every depth. Arrays keep their order.
// - The manifest holds counts, schema versions, source pins and a sha256 of the records part.
//   There are no timestamps anywhere, so two runs on the same files give identical bytes.
// - It checks nothing about content. The validator (python3 content/validate_kb.py) does that.
//   This script only refuses what it cannot export: bad JSON, or a file whose type or id does not
//   match its folder and file name.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FORMAT = "m365-kb-bundle/1";

// Folder name -> record type. Order here is the order of the counts in the manifest.
const KINDS = [
  ["pins", "source-pin"],
  ["facts", "fact"],
  ["knowledge", "knowledge"],
  ["events", "change-event"],
];

export function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}

function jsonFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
}

function readRecords(dir, folder, type) {
  const records = [];
  for (const name of jsonFiles(dir)) {
    const rel = `${folder}/${name}`;
    let rec;
    try {
      rec = JSON.parse(readFileSync(join(dir, name), "utf8"));
    } catch (err) {
      throw new Error(`${rel}: not valid JSON (${err.message})`);
    }
    if (!rec || typeof rec !== "object" || Array.isArray(rec)) throw new Error(`${rel}: a record must be a JSON object`);
    if (rec.type !== type) throw new Error(`${rel}: type is ${JSON.stringify(rec.type)}, the folder says ${type}`);
    if (rec.id !== name.slice(0, -".json".length)) throw new Error(`${rel}: id ${JSON.stringify(rec.id)} does not match the file name`);
    records.push(rec);
  }
  return records;
}

// Decision 0030: a knowledge record that cites no fresh m365-baselines pin rests on an old frozen copy
// of the docs, so it is held back from the bundle (the files stay in the repo, nothing is deleted).
// It comes back by itself once a rewrite cites a fresh pin. Retired records are held back too.
export const FRESH_PIN_PREFIX = "m365-baselines";
export function isHeldBack(rec) {
  if (rec.status === "retired") return true;
  const sources = Array.isArray(rec.sources) ? rec.sources : [];
  return !sources.some((s) => s && typeof s.pin === "string" && s.pin.startsWith(FRESH_PIN_PREFIX));
}

// Builds the bundle object from <root>/content/kb. Pure: no clock, no randomness.
export function buildBundle(root) {
  const kb = join(root, "content", "kb");
  const records = [];
  const byType = {};
  let samplesExcluded = 0;
  let heldBack = 0;
  for (const [folder, type] of KINDS) {
    let list = readRecords(join(kb, folder), folder, type);
    if (type === "knowledge") {
      const kept = list.filter((rec) => !isHeldBack(rec));
      heldBack += list.length - kept.length;
      list = kept;
    }
    byType[type] = list.length;
    records.push(...list);
    samplesExcluded += jsonFiles(join(kb, "samples", folder)).length;
  }
  const sorted = records
    .map(sortKeys)
    .sort((a, b) => {
      const ka = `${a.type}/${a.id}`;
      const kb2 = `${b.type}/${b.id}`;
      return ka < kb2 ? -1 : ka > kb2 ? 1 : 0;
    });

  const schemaVersions = {};
  for (const rec of sorted) {
    const s = typeof rec.schema === "string" ? rec.schema : "unknown";
    schemaVersions[s] = (schemaVersions[s] || 0) + 1;
  }
  const sourcePins = sorted
    .filter((r) => r.type === "source-pin")
    .map((r) => ({ id: r.id, repo: r.repo, commit: r.commit, licence: r.licence, licenceCheck: r.licenceCheck }));

  const recordsText = JSON.stringify(sorted);
  const manifest = sortKeys({
    format: FORMAT,
    counts: { total: sorted.length, byType, samplesExcluded, heldBack },
    schemaVersions,
    sourcePins,
    contentSha256: createHash("sha256").update(recordsText).digest("hex"),
  });
  return { manifest, records: sorted };
}

export function bundleText(root) {
  return JSON.stringify(buildBundle(root), null, 2) + "\n";
}

function main(argv) {
  let root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") root = resolve(argv[++i]);
    else if (argv[i] === "--out") out = resolve(argv[++i]);
    else {
      console.error(`unknown argument: ${argv[i]}`);
      process.exit(2);
    }
  }
  out = out || join(root, "dist", "kb.json");
  let text;
  try {
    text = bundleText(root);
  } catch (err) {
    console.error(`export failed: ${err.message}`);
    process.exit(1);
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  const { manifest } = JSON.parse(text);
  console.log(`wrote ${out}: ${manifest.counts.total} records, sha256 ${manifest.contentSha256}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
