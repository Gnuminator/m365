// Accuracy tracker over the audit ledgers (area #122, task #445).
// Counts how often audited knowledge records were wrong, per extractor, per service and per auditor,
// by the rules in docs/design/audit-procedure.md section 7. This is the only accuracy script: the
// extractor accuracy number for #117 comes from here.
//
// Usage: node scripts/kb/accuracy.mjs [--audits <dir>] [--records <dir>] [--date YYYY-MM-DD]
//   --audits   folder of audit ledger files (default content/audits)
//   --records  folder that holds knowledge/ and facts/ record folders (default content/kb)
//   --date     the date printed in the header (default today, UTC)
// Output is sorted and dated, so two runs on the same ledgers give the same text.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// A rate below this many audited records is shown as a count only, never as a percent (procedure section 7).
export const PERCENT_MIN = 10;
// Below this many audited records the output carries a small sample warning (task #445).
export const WARN_BELOW = 20;

const WRONG = ["wrong", "misleading", "unsupported"];
const MINOR = ["minor", "overstated label"];

const emptyCounts = () => ({ audited: 0, wrong: 0, misleading: 0, unsupported: 0, minor: 0, unreadable: 0, ok: 0 });

function add(counts, judgment) {
  if (judgment === "cannot-verify") {
    counts.unreadable += 1; // reported on its own, never counted as audited or as correct
    return;
  }
  counts.audited += 1;
  if (WRONG.includes(judgment)) counts[judgment] += 1;
  else if (MINOR.includes(judgment)) counts.minor += 1;
  else if (judgment === "ok") counts.ok += 1;
  else throw new Error(`unknown judgment: ${judgment}`);
}

// Reads every .json ledger file in a folder, sorted by file name.
export function readLedgers(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));
}

// ledgers: parsed audit/1 entries. lookup(ref) returns { authors?: [{ref}], services?: [] } or null,
// where ref is "knowledge/id". An unknown record counts under "unknown" so it is never silently dropped.
export function computeAccuracy(ledgers, lookup = () => null) {
  const groups = { extractor: new Map(), service: new Map(), auditor: new Map() };
  const total = emptyCounts();
  const bump = (map, key, judgment) => {
    if (!map.has(key)) map.set(key, emptyCounts());
    add(map.get(key), judgment);
  };
  let latest = "";
  for (const ledger of ledgers) {
    if (ledger.date && ledger.date > latest) latest = ledger.date;
    const auditor = ledger.auditor?.ref ?? "unknown";
    for (const r of ledger.records ?? []) {
      const rec = lookup(r.record);
      // Extractor identity is the authors field of the audited record. Not yet known: a git history fallback,
      // every commit so far is made by the same account, so it would not tell extractors apart.
      const authors = rec?.authors?.length ? [...new Set(rec.authors.map((a) => a.ref))] : ["unknown"];
      const services = rec?.services?.length ? rec.services : ["unknown"];
      add(total, r.judgment);
      bump(groups.auditor, auditor, r.judgment);
      for (const a of authors) bump(groups.extractor, a, r.judgment);
      for (const s of services) bump(groups.service, s, r.judgment);
    }
  }
  const sorted = (m) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([key, counts]) => ({ key, ...counts }));
  return {
    audits: ledgers.length,
    latestAudit: latest || null,
    total,
    extractor: sorted(groups.extractor),
    service: sorted(groups.service),
    auditor: sorted(groups.auditor),
  };
}

// "2 of 7 audited" always, plus a percent only from PERCENT_MIN audited records up.
export function describeRate(count, audited) {
  const base = `${count} of ${audited} audited`;
  if (audited < PERCENT_MIN) return `${base}, count only`;
  return `${base}, ${Math.round((count / audited) * 100)} percent`;
}

function section(title, rows) {
  const lines = [`${title}`];
  if (!rows.length) return [...lines, "  none", ""];
  for (const r of rows) {
    const wrongAll = r.wrong + r.misleading + r.unsupported;
    const warn = r.audited < WARN_BELOW ? `  WARNING: sample of ${r.audited}, under ${WARN_BELOW}` : "";
    lines.push(`  ${r.key}${warn}`);
    lines.push(`    audited ${r.audited}: wrong ${r.wrong}, misleading ${r.misleading}, unsupported ${r.unsupported}, minor ${r.minor}, ok ${r.ok}; unreadable ${r.unreadable}`);
    lines.push(`    wrong rate: ${describeRate(wrongAll, r.audited)}; minor rate: ${describeRate(r.minor, r.audited)}`);
  }
  return [...lines, ""];
}

export function formatReport(result, date) {
  const t = result.total;
  const lines = [
    `Accuracy report, ${date}`,
    `Audits read: ${result.audits}, latest audit ${result.latestAudit ?? "none"}`,
    `All records: audited ${t.audited}, wrong or misleading or unsupported ${t.wrong + t.misleading + t.unsupported}, unreadable ${t.unreadable} (unreadable is never counted as correct)`,
    `Rules: a percent is shown only from ${PERCENT_MIN} audited records, a warning is printed under ${WARN_BELOW} (docs/design/audit-procedure.md section 7)`,
    "",
    ...section("Per extractor (authors field of the audited record)", result.extractor),
    ...section("Per service", result.service),
    ...section("Per auditor", result.auditor),
  ];
  return lines.join("\n").trimEnd() + "\n";
}

function makeLookup(recordsDir) {
  return (ref) => {
    const [type, ...rest] = ref.split("/");
    const folder = type === "fact" ? "facts" : type;
    const p = join(recordsDir, folder, `${rest.join("/")}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const audits = opt("--audits", join(root, "content", "audits"));
  const records = opt("--records", join(root, "content", "kb"));
  const date = opt("--date", new Date().toISOString().slice(0, 10));
  process.stdout.write(formatReport(computeAccuracy(readLedgers(audits), makeLookup(records)), date));
}
