// Audit queue: which knowledge base records nobody has audited yet, by service, trust label and age,
// plus how many audited records were changed after their last audit. The planner turns this list into audit tasks.
// Read only. Usage: node scripts/kb/audit-queue.mjs [--list]
// Reads content/kb/{knowledge,facts,events}/*.json and content/audits/*.json (format: docs/design/audit-procedure.md,
// docs/design/kb-record-format.md). "Changed" uses `git log` dates, so run it in a full or deep clone.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const DAY = 86400000;
const FOLDERS = [
  ["knowledge", "knowledge"],
  ["fact", "facts"],
  ["change-event", "events"],
];

const dayNumber = (date) => Math.floor(Date.parse(date.slice(0, 10) + "T00:00:00Z") / DAY);

// Records the audits cover, as "type/id" mapped to the latest audit date.
export function auditedMap(audits) {
  const map = new Map();
  for (const a of audits) {
    for (const r of a.records ?? []) {
      const prev = map.get(r.record);
      if (!prev || a.date > prev) map.set(r.record, a.date);
    }
  }
  return map;
}

// records: [{ ref: "knowledge/x", services?, trust?, updated?, created?, lastChanged? }]
// audits: parsed ledgers. today: "YYYY-MM-DD" (a parameter so tests are stable).
// lastChanged is the date of the last commit that touched the record file, when known.
export function auditQueue(records, audits, today) {
  const audited = auditedMap(audits);
  const now = dayNumber(today);
  const unaudited = [];
  const changedSince = [];
  for (const r of records) {
    const label = r.trust?.label ?? r.trust ?? "none";
    const date = audited.get(r.ref);
    const ageFrom = r.updated ?? r.created;
    const age = ageFrom ? Math.max(0, now - dayNumber(ageFrom)) : null;
    if (!date) {
      unaudited.push({ ref: r.ref, services: r.services?.length ? r.services : ["none"], label, age });
    } else if (r.lastChanged && dayNumber(r.lastChanged) > dayNumber(date)) {
      changedSince.push({ ref: r.ref, audited: date, changed: r.lastChanged.slice(0, 10) });
    }
  }
  // Count a record under each of its services.
  const groups = new Map();
  for (const u of unaudited) {
    for (const s of u.services) {
      const key = `${s}\t${u.label}`;
      const g = groups.get(key) ?? { service: s, label: u.label, count: 0, oldest: null, ages: [] };
      g.count++;
      if (u.age !== null) {
        g.ages.push(u.age);
        g.oldest = Math.max(g.oldest ?? 0, u.age);
      }
      groups.set(key, g);
    }
  }
  const table = [...groups.values()]
    .map(({ ages, ...g }) => g)
    .sort((a, b) => (a.service === b.service ? (a.label < b.label ? -1 : 1) : a.service < b.service ? -1 : 1));
  return {
    total: records.length,
    audited: records.length - unaudited.length,
    unaudited: unaudited.sort((a, b) => (a.ref < b.ref ? -1 : 1)),
    table,
    changedSince: changedSince.sort((a, b) => (a.ref < b.ref ? -1 : 1)),
  };
}

export function format(q, { list = false } = {}) {
  const lines = [];
  lines.push(`Records: ${q.total}, audited: ${q.audited}, unaudited: ${q.unaudited.length}, audited but changed since: ${q.changedSince.length}`);
  lines.push("", "Unaudited by service and trust label (a record with two services counts under both):");
  lines.push("service | trust label | records | oldest (days)");
  lines.push("--- | --- | --- | ---");
  for (const g of q.table) lines.push(`${g.service} | ${g.label} | ${g.count} | ${g.oldest ?? "unknown"}`);
  if (q.table.length === 0) lines.push("(none)");
  if (list && q.unaudited.length) {
    lines.push("", "Unaudited records:");
    for (const u of q.unaudited) lines.push(`${u.ref} (${u.label}, ${u.age ?? "unknown"} days)`);
  }
  if (q.changedSince.length) {
    lines.push("", "Audited, then changed after the audit date:");
    for (const c of q.changedSince) lines.push(`${c.ref}: audited ${c.audited}, changed ${c.changed}`);
  }
  return lines.join("\n");
}

function gitLastChanged(root, file) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], { cwd: root, encoding: "utf8" }).trim();
    return out || undefined;
  } catch {
    return undefined;
  }
}

export function loadRecords(root) {
  const records = [];
  for (const [type, folder] of FOLDERS) {
    const dir = join(root, "content", "kb", folder);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
      const data = JSON.parse(readFileSync(join(dir, f), "utf8"));
      records.push({ ...data, ref: `${type}/${data.id}`, lastChanged: gitLastChanged(root, join("content", "kb", folder, f)) });
    }
  }
  return records;
}

export function loadAudits(root) {
  const dir = join(root, "content", "audits");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((x) => x.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const today = new Date().toISOString().slice(0, 10);
  const q = auditQueue(loadRecords(root), loadAudits(root), today);
  console.log(format(q, { list: process.argv.includes("--list") }));
}
