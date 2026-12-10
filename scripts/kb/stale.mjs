// Report only: lists knowledge records whose review date has passed, by service and age.
// A record is stale when trust.nextReview is before today and its status is not retired. Records without a
// nextReview (unverified ones) are not stale, they were never checked. Always exits 0.
// Usage: node scripts/kb/stale.mjs [--today YYYY-MM-DD] [--dir content/kb/knowledge]
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const DAY = 86400000;
const dayNumber = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);

// records: parsed knowledge records. Returns [{ id, services, nextReview, daysPast }], oldest review first.
export function findStale(records, today) {
  const t = dayNumber(today);
  const out = [];
  for (const r of records) {
    const next = r.trust?.nextReview;
    if (!next || r.status === "retired") continue;
    const daysPast = t - dayNumber(next);
    if (daysPast > 0) out.push({ id: r.id, services: r.services ?? [], nextReview: next, daysPast });
  }
  return out.sort((a, b) => b.daysPast - a.daysPast || (a.id < b.id ? -1 : 1));
}

export function readRecords(dir) {
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => JSON.parse(readFileSync(join(dir, n), "utf8")));
}

// Text of the report: the count first, then one block per service.
export function report(stale, checked, today) {
  const lines = [`Stale records: ${stale.length} of ${checked} knowledge records past nextReview on ${today}`];
  const byService = new Map();
  for (const s of stale) for (const svc of s.services.length ? s.services : ["(no service)"]) {
    if (!byService.has(svc)) byService.set(svc, []);
    byService.get(svc).push(s);
  }
  for (const svc of [...byService.keys()].sort()) {
    lines.push(`${svc}:`);
    for (const s of byService.get(svc)) lines.push(`  ${s.id}  review was due ${s.nextReview}, ${s.daysPast} days ago`);
  }
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : dflt;
  };
  const today = arg("--today", new Date().toISOString().slice(0, 10));
  const dir = arg("--dir", fileURLToPath(new URL("../../content/kb/knowledge", import.meta.url)));
  const records = readRecords(dir);
  console.log(report(findStale(records, today), records.length, today));
}
