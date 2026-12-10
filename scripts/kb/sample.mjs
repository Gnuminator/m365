// Draws the audit sample for a batch of knowledge base records, by the plain rule in
// docs/design/audit-procedure.md section 4, so nobody draws by feel. Deterministic.
// Usage: node scripts/kb/sample.mjs <batch ids file>
// The file has one record per line: "type/id" (for example knowledge/ca-grant-controls-all-or-one) or a bare id,
// which is looked up in content/kb/knowledge and then content/kb/facts. Blank lines and lines starting with # are ignored.
// Prints the sample, the rule used, the count and the services covered. Exits 1 if an id cannot be found.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// How many records the size rule asks for, before the additions in steps 3 and 4.
export function baseCount(n) {
  if (n <= 10) return n;
  if (n <= 50) return Math.min(n, Math.max(10, Math.ceil(n * 0.25)));
  return Math.max(25, Math.ceil(n * 0.1));
}

// Plain rule for step 2: cut the sorted list into `base` equal slices and take the record in the middle of
// each slice. Positions count from 1: position k (k = 0 to base - 1) is floor((k + 0.5) * n / base) + 1.
// This spreads the picks over the whole list, last slice included. For 30 records and 10 picks it is every third
// record starting at the second, as in the procedure's example.
export function drawPositions(n, base) {
  if (base >= n) return Array.from({ length: n }, (_, i) => i + 1);
  return Array.from({ length: base }, (_, k) => Math.floor(((k + 0.5) * n) / base) + 1);
}

// records: [{ id, services?, trust?, status? }]. Returns the sample and how it was drawn.
export function sample(records) {
  const sorted = [...records].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const n = sorted.length;
  const base = baseCount(n);
  const picked = new Map(); // id -> reason

  // Step 2: the draw.
  for (const pos of drawPositions(n, base)) picked.set(sorted[pos - 1].id, "draw");

  // Step 3: higher trust label or published, on top of the count.
  for (const r of sorted) {
    const label = r.trust?.label ?? r.trust ?? "unverified";
    if (!picked.has(r.id) && (label !== "unverified" || r.status === "published")) picked.set(r.id, "higher label or published");
  }

  // Step 4: every service in the batch has at least one sampled record. For each service still missing,
  // alphabetically, add the first record (by sorted id) that carries it.
  const servicesOf = (r) => r.services ?? [];
  const covered = new Set(sorted.filter((r) => picked.has(r.id)).flatMap(servicesOf));
  const all = [...new Set(sorted.flatMap(servicesOf))].sort();
  for (const svc of all) {
    if (covered.has(svc)) continue;
    const r = sorted.find((x) => servicesOf(x).includes(svc));
    picked.set(r.id, `service coverage (${svc})`);
    servicesOf(r).forEach((s) => covered.add(s));
  }

  const items = sorted.filter((r) => picked.has(r.id)).map((r) => ({ id: r.id, reason: picked.get(r.id) }));
  const ruleText =
    n === 0
      ? "empty batch"
      : base >= n
        ? `batch of ${n} (at most 10): every record`
        : `batch of ${n}: ${base} by size rule, the middle record of each of ${base} equal slices of the sorted ids (positions ${drawPositions(n, base).join(", ")})`;
  return { batchSize: n, base, rule: ruleText, items, services: all };
}

function loadRecord(root, line) {
  const [maybeType, ...rest] = line.split("/");
  const types = rest.length ? [maybeType] : ["knowledge", "facts"];
  const id = rest.length ? rest.join("/") : line;
  for (const t of types) {
    const dir = t === "fact" ? "facts" : t === "knowledge" ? "knowledge" : t;
    const p = join(root, "content", "kb", dir, `${id}.json`);
    if (existsSync(p)) {
      const d = JSON.parse(readFileSync(p, "utf8"));
      return { id: rest.length ? `${maybeType}/${id}` : id, services: d.services, trust: d.trust, status: d.status };
    }
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node scripts/kb/sample.mjs <batch ids file>");
    process.exit(2);
  }
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const lines = readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const records = [];
  const missing = [];
  for (const line of lines) {
    const r = loadRecord(root, line);
    if (r) records.push(r);
    else missing.push(line);
  }
  if (missing.length) {
    for (const m of missing) console.error(`not found: ${m}`);
    process.exit(1);
  }
  const s = sample(records);
  console.log(`Rule: ${s.rule}`);
  console.log(`Higher label and service coverage records are added on top (audit procedure section 4, steps 3 and 4).`);
  console.log(`Sample: ${s.items.length} of ${s.batchSize}`);
  for (const it of s.items) console.log(`  ${it.id}  (${it.reason})`);
  console.log(`Services in batch: ${s.services.join(", ") || "none"}`);
}
