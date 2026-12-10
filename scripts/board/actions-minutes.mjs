// Sums GitHub Actions run time for one month from the Actions API, by workflow. Read only.
// Usage: node scripts/board/actions-minutes.mjs [--month YYYY-MM] [--json] [--limit N]
// Env: ACTIONS_MINUTES_REPO (default Gnuminator/m365).
//
// What is counted, and why it is an estimate (Assumption, not verified against the billing page):
// - Every workflow run created in the month, every job of it that has a start and an end time.
// - Each job is rounded UP to whole minutes, which is how GitHub bills a hosted job. Jobs on a Linux
//   runner count 1 minute per minute. The multiplier for other runners is not applied: this repo uses
//   ubuntu runners only (Assumption, the script lists every runner label it saw).
// - The "timing" endpoint of a run has a billable field, but it showed 0 for every run seen on
//   3 Dec 2026 although the repo is private, so it is not used. Billing data may lag, or the endpoint
//   may not fill it. Not yet known.
// - Queue time and re-run attempts are not billed: only started_at to completed_at of each job.
//   A re-run attempt's jobs are listed by the API with the run (filter=latest hides older attempts,
//   so this script asks for all attempts).
// The query is: GET repos/<repo>/actions/runs?created=<day>&per_page=100 for each day of the month
// (the list is capped at 1,000 results per query, so a busy day makes the script fail loudly), then for each run
// GET repos/<repo>/actions/runs/<id>/jobs?filter=all&per_page=100.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const execFileAsync = promisify(execFile);

export const PLAN_MINUTES = 2000; // GitHub Free private repo allowance (Assumption, from the project notes)

const monthStart = (month) => `${month}-01T00:00:00Z`;
function nextMonth(month) {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

// Rounds a job up to whole minutes. A job with no start or end counts as 0.
export function jobMinutes(job) {
  if (!job.started_at || !job.completed_at) return 0;
  const ms = Date.parse(job.completed_at) - Date.parse(job.started_at);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 60000);
}

// Pure. runs: workflow run objects. jobsByRun: { "<id>": [job objects] }.
export function summarise(runs, jobsByRun, month) {
  const byWorkflow = {};
  const runners = new Set();
  let total = 0;
  let jobs = 0;
  let skipped = 0;
  const endExclusive = Date.parse(monthStart(nextMonth(month)));
  const start = Date.parse(monthStart(month));
  for (const run of runs) {
    const created = Date.parse(run.created_at);
    if (!(created >= start && created < endExclusive)) continue;
    const name = run.name || run.path || "unknown";
    const w = (byWorkflow[name] = byWorkflow[name] || { runs: 0, jobs: 0, minutes: 0 });
    w.runs += 1;
    for (const job of jobsByRun[String(run.id)] || []) {
      const mins = jobMinutes(job);
      if (!job.completed_at) skipped += 1;
      w.jobs += 1;
      w.minutes += mins;
      jobs += 1;
      total += mins;
      for (const label of job.labels || []) runners.add(label);
    }
  }
  return { month, totalMinutes: total, runs: Object.values(byWorkflow).reduce((a, w) => a + w.runs, 0), jobs, jobsStillRunning: skipped, byWorkflow, runnerLabels: [...runners].sort() };
}

export function formatSummary(s, plan = PLAN_MINUTES) {
  const rows = Object.entries(s.byWorkflow).sort((a, b) => b[1].minutes - a[1].minutes || a[0].localeCompare(b[0]));
  const w = Math.max(8, ...rows.map(([n]) => n.length));
  const lines = [
    `Actions minutes for ${s.month} (estimate: each job rounded up to whole minutes)`,
    "",
    `${"workflow".padEnd(w)}  runs  jobs  minutes`,
    ...rows.map(([n, v]) => `${n.padEnd(w)}  ${String(v.runs).padStart(4)}  ${String(v.jobs).padStart(4)}  ${String(v.minutes).padStart(7)}`),
    `${"total".padEnd(w)}  ${String(s.runs).padStart(4)}  ${String(s.jobs).padStart(4)}  ${String(s.totalMinutes).padStart(7)}`,
    "",
    `${s.totalMinutes} of ${plan} minutes (${Math.round((s.totalMinutes / plan) * 1000) / 10} percent).`,
    `Runner labels seen: ${s.runnerLabels.join(", ") || "none"}. Jobs still running: ${s.jobsStillRunning}.`,
  ];
  return lines.join("\n");
}

export async function ghList(path, key) {
  // GitHub answers 502 now and then on busy days, so each call is tried up to 4 times.
  for (let attempt = 1; ; attempt++) {
    try {
      const { stdout } = await execFileAsync("gh", ["api", path, "--paginate", "--slurp"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
      return JSON.parse(stdout).flatMap((page) => (key ? page[key] || [] : page));
    } catch (err) {
      if (attempt >= 4) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

// Collects runs and jobs. api(path, key) returns a flat list. Jobs are fetched a few at a time.
// The runs list returns at most 1,000 results per query, so runs are asked for one day at a time.
// If one day still returns 1,000 or more, the list may be cut off, so this throws instead of
// giving a total that is too low.
export const RUNS_QUERY_CAP = 1000;

function daysOf(month, today) {
  const days = [];
  const end = Date.parse(monthStart(nextMonth(month)));
  const last = Math.min(end - 86400000, Date.parse(`${today}T00:00:00Z`));
  for (let t = Date.parse(monthStart(month)); t <= last; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

export async function collect(repo, month, { api = ghList, limit = Infinity, concurrency = 6, today = new Date().toISOString().slice(0, 10) } = {}) {
  const seen = new Map();
  // A window that hits the cap is split in half until each part is under it (busy days have 1,000+ runs).
  async function fetchWindow(fromMs, toMs) {
    const iso = (t) => new Date(t).toISOString().slice(0, 19) + "Z";
    const list = await api(`repos/${repo}/actions/runs?created=${iso(fromMs)}..${iso(toMs)}&per_page=100`, "workflow_runs");
    if (list.length < RUNS_QUERY_CAP) return list;
    if (toMs - fromMs < 2000) {
      throw new Error(`${iso(fromMs)} returned ${list.length} runs in one second, which hits the ${RUNS_QUERY_CAP} result cap; the total would be too low`);
    }
    const mid = Math.floor((fromMs + toMs) / 2000) * 1000;
    return [...(await fetchWindow(fromMs, mid)), ...(await fetchWindow(mid + 1000, toMs))];
  }
  for (const day of daysOf(month, today)) {
    const start = Date.parse(`${day}T00:00:00Z`);
    for (const r of await fetchWindow(start, start + 86400000 - 1000)) seen.set(r.id, r);
  }
  const runs = [...seen.values()].filter((r) => Date.parse(r.created_at) < Date.parse(monthStart(nextMonth(month)))).slice(0, limit);
  const jobsByRun = {};
  let next = 0;
  async function worker() {
    while (next < runs.length) {
      const run = runs[next++];
      jobsByRun[String(run.id)] = await api(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all&per_page=100`, "jobs");
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(runs.length, 1)) }, worker));
  return { runs, jobsByRun };
}

async function main(argv) {
  let month = new Date().toISOString().slice(0, 7);
  let json = false;
  let limit = Infinity;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--month") month = argv[++i];
    else if (argv[i] === "--json") json = true;
    else if (argv[i] === "--limit") limit = Number(argv[++i]);
    else {
      console.error(`unknown argument: ${argv[i]}`);
      process.exit(2);
    }
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "") || !(limit > 0)) {
    console.error("usage: --month YYYY-MM, --limit N (a positive number)");
    process.exit(2);
  }
  const repo = process.env.ACTIONS_MINUTES_REPO || "Gnuminator/m365";
  let data;
  try {
    data = await collect(repo, month, { limit });
  } catch (err) {
    console.error(`could not read Actions data with gh: ${String(err.message).split("\n")[0]}`);
    process.exit(1);
  }
  const s = summarise(data.runs, data.jobsByRun, month);
  console.log(json ? JSON.stringify(s, null, 2) : formatSummary(s));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
