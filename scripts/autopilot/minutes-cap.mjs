// TEMPORARY (decision 0025): a light cap on GitHub Actions minutes while the repos are private.
// Remove this file, its lines in tick.mjs and the settings lines once the repos are public (public repos have free minutes).
// Pure decision plus an incremental reader. The count is an estimate (each job rounded up, like actions-minutes.mjs).
// This file is under scripts/autopilot/, so it is a guardrail path: the owner merges changes by hand.
import { ghList, jobMinutes, RUNS_QUERY_CAP } from "../board/actions-minutes.mjs";

// Runs created in the last SETTLE_MS are not counted yet: their jobs may still be running, and a running job has no end time.
// Assumption: no job runs longer than this. A longer job, or a re-run attempt added later, counts 0 or is missed for good
// (a small permanent undercount, accepted for a temporary soft cap, see decision 0025).
export const SETTLE_MS = 30 * 60 * 1000;

// Pure. used: whole minutes used this month, or null when unknown. An unknown number fails closed (reached: true).
export function capDecision({ used, plan, capPercent }) {
  if (used === null || !Number.isFinite(used)) {
    return { known: false, used: null, plan, capPercent, percent: null, reached: true, line: `Actions minutes: UNKNOWN (could not be read), cap treated as REACHED, promote and start nothing new. TEMPORARY until the repos are public.` };
  }
  const percent = Math.floor((used / plan) * 1000) / 10; // rounded down, so "80" is never shown while the cap is not reached
  const reached = used >= (plan * capPercent) / 100;
  return {
    known: true,
    used,
    plan,
    capPercent,
    percent,
    reached,
    line: `Actions minutes: ${used} of ${plan} this month (${percent} percent), cap ${capPercent} percent: ${reached ? "REACHED, promote and start nothing new" : "ok"}. TEMPORARY until the repos are public.`,
  };
}

const monthStartIso = (month) => `${month}-01T00:00:00Z`;
const iso = (t) => new Date(t).toISOString().slice(0, 19) + "Z";

// Counts the minutes of runs created in [fromMs, toMs) for one repo. api(path, key) returns a flat list.
export async function scanWindow(repo, fromMs, toMs, api = ghList) {
  async function runsIn(a, b) {
    const list = await api(`repos/${repo}/actions/runs?created=${iso(a)}..${iso(b)}&per_page=100`, "workflow_runs");
    if (list.length < RUNS_QUERY_CAP) return list;
    if (b - a < 2000) throw new Error(`${iso(a)} returned ${list.length} runs in one second, over the ${RUNS_QUERY_CAP} result cap`);
    const mid = Math.floor((a + b) / 2000) * 1000;
    return [...(await runsIn(a, mid)), ...(await runsIn(mid + 1000, b))];
  }
  if (toMs <= fromMs) return 0;
  const seen = new Map();
  for (const r of await runsIn(fromMs, toMs - 1000)) seen.set(r.id, r);
  const runs = [...seen.values()].filter((r) => Date.parse(r.created_at) >= fromMs && Date.parse(r.created_at) < toMs);
  let total = 0;
  let next = 0;
  async function worker() {
    while (next < runs.length) {
      const run = runs[next++];
      for (const job of await api(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all&per_page=100`, "jobs")) total += jobMinutes(job);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, Math.max(runs.length, 1)) }, worker));
  return total;
}

// cache: the parsed JSON of the cache issue, { month, repos: { "<repo>": { minutes, through } }, updated }, or null.
// Returns { used, warnings, cache, scanned } where cache is the new, advanced cache (the planner writes it back).
// The first repo must be readable, else used is null. A later repo that cannot be read warns and counts what the cache holds.
// AUTOPILOT_MINUTES_USED overrides everything (tests, or a number from the billing page). Anyone who can set the
// environment or edit the cache issue can change the count: this is a soft cap, not a security control.
export async function readMinutesUsed(repos, { env = process.env, now = Date.now(), cache = null, scan = scanWindow } = {}) {
  const warnings = [];
  if (env.AUTOPILOT_MINUTES_USED !== undefined && env.AUTOPILOT_MINUTES_USED !== "") {
    const n = Number(env.AUTOPILOT_MINUTES_USED);
    return Number.isFinite(n) && n >= 0 ? { used: Math.ceil(n), warnings, cache: null, scanned: 0 } : { used: null, warnings: [`AUTOPILOT_MINUTES_USED "${env.AUTOPILOT_MINUTES_USED}" is not a number`], cache: null, scanned: 0 };
  }
  const month = new Date(now).toISOString().slice(0, 7);
  const monthStart = Date.parse(monthStartIso(month));
  // Whole seconds: GitHub's created_at has second precision, so a cutoff with milliseconds would drop the runs of one second.
  const cutoff = Math.floor((now - SETTLE_MS) / 1000) * 1000;
  const old = cache && cache.month === month && cache.repos && typeof cache.repos === "object" ? cache : { month, repos: {} };
  const next = { month, repos: {}, updated: new Date(now).toISOString() };
  let total = 0;
  let scanned = 0;
  for (let i = 0; i < repos.length; i++) {
    const repo = repos[i];
    const e = old.repos[repo];
    const valid = e && Number.isFinite(e.minutes) && e.minutes >= 0 && Number.isFinite(Date.parse(e.through)) && Date.parse(e.through) >= monthStart && Date.parse(e.through) <= now;
    const from = valid ? Date.parse(e.through) : monthStart;
    const before = valid ? e.minutes : 0;
    try {
      const added = cutoff > from ? await scan(repo, from, cutoff) : 0;
      scanned += cutoff > from ? 1 : 0;
      next.repos[repo] = { minutes: before + added, through: new Date(Math.max(from, cutoff)).toISOString() };
      total += before + added;
    } catch (err) {
      if (i === 0) return { used: null, warnings: [`minutes of ${repo} could not be read`], cache: null, scanned };
      warnings.push(`minutes of ${repo} could not be read, the total may be too low`);
      if (valid) {
        next.repos[repo] = e;
        total += e.minutes;
      }
    }
  }
  return { used: total, warnings, cache: next, scanned };
}

// Should the planner write the new cache back? Yes when there is a new cache, no warnings, and either no old cache or
// the new one is 30 minutes or more ahead of the old one.
export function refreshDue(oldCache, newCache, warnings) {
  return !!newCache && warnings.length === 0 && (!oldCache || oldestThrough(newCache) - oldestThrough(oldCache) >= 30 * 60 * 1000);
}

// The oldest `through` of a cache, in ms. Garbage entries (null, no date) count as 0, so the cache looks old.
export function oldestThrough(cache) {
  const vals = cache && cache.repos && typeof cache.repos === "object" ? Object.values(cache.repos).map((e) => (e && Date.parse(e.through)) || 0) : [];
  return vals.length ? Math.min(...vals) : 0;
}

// The text kept on the first line of the cache issue.
export const CACHE_PREFIX = "Minutes cache: ";
export function parseCacheBody(body) {
  const m = String(body || "").match(/^Minutes cache: (\{.*\})\s*$/m);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}
export const cacheLine = (cache) => CACHE_PREFIX + JSON.stringify(cache);
