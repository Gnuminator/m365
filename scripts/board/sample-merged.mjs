// Draws the weekly sample of merged PRs for the reviewer escape check, read only.
// Rule: take the PRs merged in one ISO week (Monday 00:00 UTC to the next Monday), order them by merge time
// (oldest first, ties by PR number), keep every third one (the 3rd, 6th, 9th, ...), and stop at five.
// Output is one line per PR: number, merge time, title. Needs the gh CLI signed in. Writes nothing anywhere.
// Usage: node scripts/board/sample-merged.mjs [--week YYYY-Www] [--count N] [--json]
// Default week is the last full ISO week. Env: SAMPLE_REPO (default Gnuminator/m365).
//
// Notes and limits:
// - The rule is plain on purpose, so nobody picks the PRs they like. Fewer than three merged PRs in a week
//   gives an empty sample, and the note for that week says so.
// - Assumption: the pulls API lists closed PRs newest first, so the script pages until a page ends before the week.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const DAY = 864e5;

// Monday 00:00 UTC of the given ISO week, in ms.
export function isoWeekStart(label) {
  const m = /^(\d{4})-W(\d{2})$/.exec(label || "");
  if (!m) throw new Error(`Bad week "${label}", expected YYYY-Www`);
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (week < 1 || week > 53) throw new Error(`Bad week number in "${label}"`);
  const jan4 = Date.UTC(year, 0, 4);
  const jan4Day = (new Date(jan4).getUTCDay() + 6) % 7; // Monday is 0
  return jan4 - jan4Day * DAY + (week - 1) * 7 * DAY;
}

// ISO week label of a time in ms.
export function isoWeekLabel(ms) {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7;
  const thursday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + (3 - day) * DAY;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

// Pure. prs: pull objects (merged_at may be null). Returns the sample for the week.
export function drawSample({ prs, week, count = 5 }) {
  const start = isoWeekStart(week);
  const end = start + 7 * DAY;
  const merged = prs
    .filter((p) => p.merged_at && Date.parse(p.merged_at) >= start && Date.parse(p.merged_at) < end)
    .sort((a, b) => Date.parse(a.merged_at) - Date.parse(b.merged_at) || a.number - b.number);
  const sample = merged.filter((_, i) => (i + 1) % 3 === 0).slice(0, count);
  return { week, mergedCount: merged.length, sample };
}

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function fetchClosed(repo, sinceMs) {
  const all = [];
  for (let page = 1; page <= 30; page++) {
    const batch = JSON.parse(gh(["api", `repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`]));
    all.push(...batch);
    if (batch.length < 100) break;
    const oldest = batch.reduce((a, p) => Math.min(a, Date.parse(p.updated_at)), Infinity);
    if (oldest < sinceMs) break;
  }
  return all;
}

function main(argv) {
  const flag = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const week = flag("--week") || isoWeekLabel(Date.now() - 7 * DAY);
  const count = Number(flag("--count") || 5);
  const repo = process.env.SAMPLE_REPO || "Gnuminator/m365";
  const prs = fetchClosed(repo, isoWeekStart(week));
  const result = drawSample({ prs, week, count });
  if (argv.includes("--json")) {
    console.log(JSON.stringify({ ...result, sample: result.sample.map((p) => ({ number: p.number, merged_at: p.merged_at, title: p.title })) }, null, 2));
    return;
  }
  console.log(`Week ${result.week}: ${result.mergedCount} merged, ${result.sample.length} drawn`);
  for (const p of result.sample) console.log(`#${p.number}\t${p.merged_at}\t${p.title}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
