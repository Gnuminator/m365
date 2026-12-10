// Board snapshot for the autopilot planner, workers and reviewer.
// Read only. Needs the gh CLI to be signed in. Usage: node scripts/autopilot/tick.mjs [--json]
import { execFileSync } from "node:child_process";
import { capDecision, readMinutesUsed, parseCacheBody, cacheLine, refreshDue as cacheRefreshDue } from "./minutes-cap.mjs"; // TEMPORARY, see decision 0025
import { lintIssues } from "../board/lint.mjs";
import { findStuck } from "../board/stuck.mjs";

const REPO = process.env.AUTOPILOT_REPO || "Gnuminator/m365";
const NOW = Date.now();

// A transient failure (a 5xx, rate limit or dropped connection) is retried, so one 502 does not end the snapshot and
// leave a worker silent. A 404 or other client error is not retried: tryApi() relies on failing fast.
const TRANSIENT = /HTTP (?:5\d\d|429)|rate limit|timed? ?out|ECONNRESET|ETIMEDOUT|EAI_AGAIN|unexpected EOF|connection (?:reset|refused)/i;
const ATTEMPTS = 3;
const RETRY_MS = Number(process.env.AUTOPILOT_RETRY_MS ?? 1000);
const sleep = (ms) => ms > 0 && Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function api(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const out = execFileSync("gh", ["api", `repos/${REPO}/${path}`], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
      return JSON.parse(out);
    } catch (e) {
      const text = `${e.stderr || ""} ${e.message || ""}`;
      if (attempt >= ATTEMPTS || !TRANSIENT.test(text)) throw e;
      sleep(RETRY_MS * attempt);
    }
  }
}
function tryApi(path, fallback) {
  try {
    return api(path);
  } catch (e) {
    return fallback;
  }
}
const hoursSince = (iso) => Math.round(((NOW - Date.parse(iso)) / 36e5) * 10) / 10;
const labelNames = (x) => x.labels.map((l) => l.name);
const labelNum = (x, prefix, dflt) => {
  const l = labelNames(x).find((n) => n.startsWith(prefix));
  return l ? l.slice(prefix.length) : dflt;
};
const kind = (title) =>
  /^Epic:/i.test(title) ? "epic" : /^Area:/i.test(title) ? "area" : /^Decide:/i.test(title) ? "decision" : "task";

// 1. Settings: lines like "key: value" in docs/autopilot/settings.yml on the default branch.
// Only a hand merged pull request changes that file (it is a guardrail path). It holds the safety lines and the
// ceiling for workers (max_workers_limit). The day to day pause lives in labels on the work plan issue, see below.
// (Until 3 Dec 2026 these lines lived in issue #99, which was retired: see decision 0019.)
const SETTINGS_PATH = "docs/autopilot/settings.yml";
const SETTINGS_REF = process.env.AUTOPILOT_SETTINGS_REF || "main";
const MAX_PAGES = 50; // 5000 open items. Hitting this is reported, never silent.
const open = [];
let listTruncated = false;
for (let page = 1; ; page++) {
  if (page > MAX_PAGES) {
    listTruncated = true;
    break;
  }
  const batch = api(`issues?state=open&per_page=100&page=${page}`);
  open.push(...batch);
  if (batch.length < 100) break;
}
const issues = open.filter((i) => !i.pull_request);
const prs = open.filter((i) => i.pull_request);
let settingsText = null;
let controlLookupProblem = "";
try {
  const f = api(`contents/${SETTINGS_PATH}?ref=${SETTINGS_REF}`);
  settingsText = Buffer.from(f.content || "", f.encoding === "base64" ? "base64" : "utf8").toString("utf8");
} catch (e) {
  controlLookupProblem = `${SETTINGS_PATH} could not be read`;
}
const control = {
  autopilot: "off",
  max_workers_limit: "", // a missing line is reported and counts as 0
  active_epics: "",
  active_areas: "2",
  max_active_epics: "6",
  review_queue_limit: "6",
  stale_hours: "3",
  stop_after: "",
  // TEMPORARY (decision 0025). Both lines missing means no cap. One line missing or unreadable fails closed.
  actions_minutes_plan: "",
  actions_minutes_cap_percent: "",
};
if (settingsText !== null) {
  // AUTOPILOT_CONTROL_BODY lets us test bad settings without editing the real file.
  for (const line of (process.env.AUTOPILOT_CONTROL_BODY ?? settingsText).split("\n")) {
    const m = line.match(/^\s*(autopilot|max_workers_limit|active_epics|active_areas|max_active_epics|review_queue_limit|stale_hours|stop_after|actions_minutes_plan|actions_minutes_cap_percent):\s*(.*?)\s*$/);
    if (m) control[m[1]] = m[2];
  }
}
// Fail closed: a setting that cannot be read never keeps the autopilot running.
const problems = [];
if (controlLookupProblem) problems.push(`${controlLookupProblem}, treating as OFF`);
if (listTruncated) problems.push(`more than ${MAX_PAGES * 100} open items, the board below is incomplete, treating as OFF`);
let stopAfterPassed = false;
if (control.stop_after) {
  const t = Date.parse(control.stop_after);
  if (Number.isNaN(t)) {
    problems.push(`stop_after "${control.stop_after}" cannot be read, treating as OFF (use 2026-12-05T06:00:00+01:00)`);
    stopAfterPassed = true;
  } else if (t < NOW) {
    stopAfterPassed = true;
  }
}
const wholeNumber = (v) => (/^\d+$/.test(String(v).trim()) ? Number(v) : null);
let workersLimit = wholeNumber(control.max_workers_limit);
if (workersLimit === null) {
  problems.push(`max_workers_limit "${control.max_workers_limit}" is not a whole number, using 0`);
  workersLimit = 0;
}
let maxWorkers = workersLimit; // lowered below by a workers:N label on the work plan issue, never raised
let reviewLimit = wholeNumber(control.review_queue_limit);
if (reviewLimit === null) {
  problems.push(`review_queue_limit "${control.review_queue_limit}" is not a whole number, using 0`);
  reviewLimit = 0;
}
let staleHours = wholeNumber(control.stale_hours);
if (staleHours === null || staleHours < 1) {
  problems.push(`stale_hours "${control.stale_hours}" is not usable, using 3`);
  staleHours = 3;
}
// Fail closed on an incomplete board too: running on a partial list could hand out work twice or miss a stale claim.
let on = settingsText !== null && control.autopilot === "on" && !stopAfterPassed && !listTruncated;
// TEMPORARY Actions minutes cap (decision 0025, until the repos are public). Over the cap: no worker starts, the
// planner promotes nothing and opens no area. Reviews, merges and housekeeping keep running (they finish work).
// The month's minutes are an estimate from the Actions API (scripts/board/actions-minutes.mjs). Unreadable fails closed.
const minutesRepos = (process.env.AUTOPILOT_MINUTES_REPOS || `${REPO},Gnuminator/claude-workspace`).split(",").map((s) => s.trim()).filter(Boolean);
const MINUTES_CACHE_ISSUE = Number(process.env.AUTOPILOT_MINUTES_CACHE_ISSUE || 745);
let minutesCap = null; // null: no cap configured
if (control.actions_minutes_plan !== "" || control.actions_minutes_cap_percent !== "") {
  const plan = wholeNumber(control.actions_minutes_plan);
  const capPercent = wholeNumber(control.actions_minutes_cap_percent);
  if (!plan || !capPercent || capPercent > 100) {
    problems.push(`actions_minutes_plan "${control.actions_minutes_plan}" or actions_minutes_cap_percent "${control.actions_minutes_cap_percent}" cannot be used, treating the minutes cap as REACHED`);
    minutesCap = { ...capDecision({ used: null, plan: plan || 0, capPercent: capPercent || 0 }), warnings: [] };
  } else {
    // The month is not recounted each tick: the planner keeps a running count in the cache issue, and the tick only
    // counts the runs created since (a few calls instead of thousands).
    const cacheIssue = tryApi(`issues/${MINUTES_CACHE_ISSUE}`, null);
    const oldCache = cacheIssue ? parseCacheBody(cacheIssue.body) : null;
    const r = await readMinutesUsed(minutesRepos, { cache: oldCache });
    for (const w of r.warnings) problems.push(w);
    // Refresh the cache when it would move on by 30 minutes or more, or when there is none. Only the planner writes it.
    const refreshDue = cacheRefreshDue(oldCache, r.cache, r.warnings);
    minutesCap = {
      ...capDecision({ used: r.used, plan, capPercent }),
      warnings: r.warnings,
      cache: r.cache,
      cacheIssue: MINUTES_CACHE_ISSUE,
      refreshDue,
      usedCache: !!oldCache,
      scannedRepos: r.scanned,
    };
  }
}
const capReached = minutesCap ? minutesCap.reached : false;
// The pause switch: labels on the work plan issue. `autopilot-stop` (the owner adds it from his phone, nobody else
// removes it) turns everything off. `workers:N` (any agent may set it, one label) lowers max_workers to N, never above
// max_workers_limit. No `workers:` label means the limit. If the work plan issue can not be read the labels are
// unknown, and an unknown stop switch fails closed.
const pause = { known: false, stop: false, workers: null };
// Work selection. Only work under the active epics is eligible. The PLANNER owns the choice, in the work plan
// issue, so the owner does not have to pick work by hand. The settings file keeps only the safety lines and a few hard
// rules that the planner can not talk its way around: the cap, the never list and the vetoing labels below.
// If the work plan issue can not be read, fall back to the active_epics line in the settings file (the owner's own line).
const WORK_PLAN_NUMBER = Number(process.env.AUTOPILOT_WORK_PLAN_ISSUE || 593);
const NEVER_EPICS = new Set([158, 161]); // Tools and Play are backlogged (the owner, 3 Dec 2026)
const NEVER_LABELS = ["needs-owner", "hold", "area:rooms"];
const MAX_EPICS_HARD = 10;
const numbersFrom = (s) =>
  String(s || "")
    .split(/[,\s]+/)
    .map((x) => x.replace(/^#/, ""))
    .filter((x) => /^\d+$/.test(x))
    .map(Number);
let plan = null;
try {
  const p = api(`issues/${WORK_PLAN_NUMBER}`);
  if (p.pull_request || p.state !== "open" || !/^Autopilot work plan$/i.test(p.title)) {
    problems.push(`work plan #${WORK_PLAN_NUMBER} is not an open issue titled "Autopilot work plan", using the settings file active_epics`);
  } else {
    pause.known = true;
    const labels = labelNames(p);
    pause.stop = labels.includes("autopilot-stop");
    const nums = labels.map((l) => l.match(/^workers:(\d+)$/)).filter(Boolean).map((m) => Number(m[1]));
    if (nums.length) pause.workers = Math.min(...nums);
    plan = {};
    // AUTOPILOT_PLAN_BODY lets tests try other plans without editing the real issue.
    for (const line of (process.env.AUTOPILOT_PLAN_BODY ?? p.body ?? "").split("\n")) {
      const m = line.match(/^\s*(active_epics|active_areas):\s*(.*?)\s*$/);
      if (m) plan[m[1]] = m[2];
    }
    if (plan.active_epics === undefined) {
      problems.push(`work plan #${WORK_PLAN_NUMBER} has no active_epics line, using the settings file active_epics`);
      plan = null;
    }
  }
} catch (e) {
  problems.push(`work plan #${WORK_PLAN_NUMBER} could not be read, using the settings file active_epics`);
}
if (!pause.known) {
  problems.push(`the pause labels on work plan #${WORK_PLAN_NUMBER} could not be read, treating as OFF`);
  on = false;
}
if (pause.stop) {
  problems.push(`label autopilot-stop is set on work plan #${WORK_PLAN_NUMBER}, treating as OFF`);
  on = false;
}
if (pause.workers !== null) maxWorkers = Math.min(workersLimit, pause.workers);
let maxActiveEpics = wholeNumber(control.max_active_epics);
if (maxActiveEpics === null) {
  if (control.max_active_epics.trim() !== "6") problems.push(`max_active_epics "${control.max_active_epics}" is not a whole number, using 6`);
  maxActiveEpics = 6;
}
maxActiveEpics = Math.min(maxActiveEpics, MAX_EPICS_HARD);
const requestedEpics = [...new Set(numbersFrom(plan ? plan.active_epics : control.active_epics))];
if ((plan ? plan.active_epics : control.active_epics).trim() && requestedEpics.length === 0) {
  problems.push(`active_epics has no issue numbers, nothing is eligible`);
}
const activeEpics = [];
const rejectedEpics = [];
for (const n of requestedEpics) {
  let why = "";
  const e = NEVER_EPICS.has(n) ? null : tryApi(`issues/${n}`, null);
  if (NEVER_EPICS.has(n)) why = "on the never list (Play and Tools are backlogged)";
  else if (!e) why = "could not be read";
  else if (e.pull_request || e.state !== "open" || !/^Epic:/i.test(e.title)) why = "not an open Epic issue";
  else {
    const bad = labelNames(e).find((l) => NEVER_LABELS.includes(l));
    if (bad) why = `labelled ${bad}`;
  }
  if (!why && activeEpics.length >= maxActiveEpics) why = `over max_active_epics (${maxActiveEpics})`;
  if (why) rejectedEpics.push({ n, why });
  else activeEpics.push(n);
}
// active_areas: the plan may ask for fewer or equal to the cap in the settings file, never more.
const areasCap = wholeNumber(control.active_areas) ?? 2;
const areasPlan = plan ? wholeNumber(plan.active_areas) : null;
const activeAreas = areasPlan === null ? areasCap : Math.min(areasPlan, areasCap);

// 2. Tasks by status
const real = issues.filter((i) => !/^Autopilot control$/i.test(i.title)); // the retired issue #99 is not work
const status = (i) => labelNames(i).find((n) => n.startsWith("status:")) || "none";
const row = (i) => ({
  n: i.number,
  title: i.title,
  kind: kind(i.title),
  priority: Number(labelNum(i, "priority:", "9")),
  size: labelNum(i, "size:", "?"),
  area: labelNum(i, "area:", "?"),
  blocked: labelNames(i).includes("blocked"),
  needsOwner: labelNames(i).includes("needs-owner"),
  onHold: labelNames(i).includes("hold"),
  // needs-pc: only a person with network access to the public repos can do it (a Remote Control session), so no cloud worker may pick it.
  needsPc: labelNames(i).includes("needs-pc"),
  // The area a task belongs to, from its "Part of #N" line.
  partOf: Number(((i.body || "").match(/^[ \t>*-]*Part of (?:area )?#(\d+)/im) || [])[1]) || null,
  idleHours: hoursSince(i.updated_at),
  assignees: i.assignees.map((a) => a.login),
  epics: [...(i.body || "").matchAll(/epic #(\d+)/gi)].map((m) => Number(m[1])),
});
const eligible = (r) => r.epics.some((e) => activeEpics.includes(e)) || activeEpics.includes(r.n);
const rows = real.map((i) => ({ ...row(i), status: status(i) }));
const byPriority = (a, b) => a.priority - b.priority || a.n - b.n;
const readyAll = rows.filter(
  (r) => r.status === "status:ready" && r.kind === "task" && !r.blocked && !r.needsOwner && !r.onHold && !r.needsPc,
);
const needsPcTasks = rows.filter((r) => r.kind === "task" && r.needsPc && ["status:ready", "status:backlog", "status:in-review"].includes(r.status) && eligible(r));
// Only tasks under an active epic are eligible. Older ready issues are ignored, not demoted.
const ready = readyAll.filter(eligible).sort(byPriority);
const ignoredReady = readyAll.length - ready.length;
// In progress tasks. Only those claimed by the autopilot count against max_workers and can be
// released as stale. Claims made by interactive threads are left alone.
const inProgressAll = rows.filter((r) => r.status === "status:in-progress" && r.kind === "task");
const withComments = inProgressAll.map((r) => {
  const comments = tryApi(`issues/${r.n}/comments?per_page=100`, []);
  return {
    ...r,
    autopilot: comments.some((c) => /^Autopilot claim by /.test(c.body)),
    // How many times this task was already released. Two releases means it keeps failing: park it.
    releases: comments.filter((c) => /^Released after /.test(c.body)).length,
  };
});
const inProgress = withComments.filter((r) => r.autopilot);
const otherInProgress = withComments.filter((r) => !r.autopilot);
const stale = inProgress.filter((r) => r.idleHours >= staleHours);
const areas = rows.filter((r) => r.kind === "area" && eligible(r));
const epicRows = rows.filter((r) => r.kind === "epic" && activeEpics.includes(r.n));
// Epics the planner may add to the plan, best first: groundwork before knowledge building (Assumption: an
// epic whose title starts "Epic: Knowledge," or that is #70 or #83 counts as knowledge building), then
// the priority label, then the lowest number. The never list and the vetoing labels are already excluded.
const isKnowledge = (r) => /^Epic: Knowledge,/i.test(r.title) || r.n === 70 || r.n === 83;
const epicCandidates = rows
  .filter((r) => r.kind === "epic" && !activeEpics.includes(r.n) && !NEVER_EPICS.has(r.n) && !r.needsOwner)
  .filter((r) => !issues.find((i) => i.number === r.n && labelNames(i).some((l) => NEVER_LABELS.includes(l))))
  .sort((a, b) => Number(isKnowledge(a)) - Number(isKnowledge(b)) || a.priority - b.priority || a.n - b.n);
const decisions = rows.filter((r) => r.needsOwner);

// Area slots. An area is BUSY when a cloud worker can start something in it now: a ready task, a task an autopilot
// session holds, or a backlog stub the planner may promote. An open (in progress) area that is not busy but still has
// open tasks is STALLED: every task is in review, blocked, needs-pc or waits for the owner. A stalled area keeps its
// issue open but does not use up one of the active_areas slots, so the planner may open another one.
// An open area with no open task left is DONE and is closed in the Account step.
// Two hard limits keep this from running away: at most NEW_AREAS_PER_TICK new areas per tick, and at most
// MAX_OPEN_AREAS open areas in total, stalled ones included. The settings file only holds active_areas.
const NEW_AREAS_PER_TICK = 2;
const MAX_OPEN_AREAS = 8;
const taskRows = rows.filter((r) => r.kind === "task");
const claimedByAutopilot = new Set(inProgress.map((r) => r.n));
// Workers never take size:L, so an L task does not make an area busy. Assumption: the script cannot see that the
// planner may refuse a stub (thin inputs, short Done-when), so such a stub still counts as busy here. The planner text
// says to treat an area whose only open work is refused stubs as stalled and to say so in the Status comment.
const startable = (t) => !t.blocked && !t.needsOwner && !t.onHold && !t.needsPc && t.size !== "L";
const areaWork = (a) => {
  const mine = taskRows.filter((t) => t.partOf === a.n);
  return {
    mine,
    busy: mine.some((t) => (t.status === "status:ready" && startable(t)) || claimedByAutopilot.has(t.n) || (t.status === "status:backlog" && startable(t))),
    promotable: mine.some((t) => ["status:ready", "status:backlog"].includes(t.status) && startable(t)),
  };
};
const openAreaRows = areas.filter((a) => a.status === "status:in-progress").map((a) => ({ a, ...areaWork(a) }));
const busyAreas = openAreaRows.filter((x) => x.busy);
const stalledAreas = openAreaRows.filter((x) => !x.busy && x.mine.length > 0);
const doneAreas = openAreaRows.filter((x) => x.mine.length === 0);
const areaSlotsFree = Math.max(0, Math.min(NEW_AREAS_PER_TICK, activeAreas - busyAreas.length, MAX_OPEN_AREAS - openAreaRows.length));
// Areas the planner may open: not yet started, no veto label, and holding at least one task a worker could start.
const areaCandidates = areas
  .filter((a) => a.status === "status:backlog" && !a.needsOwner && !a.onHold)
  .map((a) => ({ a, ...areaWork(a) }))
  .filter((x) => x.promotable)
  .sort((x, y) => byPriority(x.a, y.a));

// Tasks whose "Closes #N" pull request is merged but whose issue is still open. A merge made by the merge bot
// does not close the issue on its own (seen 4 Dec 2026), so the planner closes these. Only a line that is exactly
// "Closes #N" counts: a sentence like "Closes #599 is NOT ..." must not close anything. A pull request that says
// "Refs #N" leaves the task open on purpose. Tasks held by an interactive thread are listed apart, not closed.
const closedPrs = [];
for (let page = 1; page <= 4; page++) {
  const batch = tryApi(`pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, []);
  closedPrs.push(...batch);
  if (batch.length < 100) break;
}
const mergedCloses = new Map();
for (const p of closedPrs) {
  if (!p.merged_at) continue;
  for (const m of String(p.body || "").matchAll(/^[ \t]*(?:[-*][ \t]+)?(?:Closes|Fixes|Resolves) #(\d+)(?:[ \t]*$|\.|[ \t]+\()/gim)) {
    if (!mergedCloses.has(Number(m[1]))) mergedCloses.set(Number(m[1]), p.number);
  }
}
const mergedButOpen = taskRows
  .filter((t) => mergedCloses.has(t.n))
  .map((t) => ({ n: t.n, pr: mergedCloses.get(t.n), status: t.status, interactive: otherInProgress.some((o) => o.n === t.n) }));

// 3. Pull requests: review and checks at head sha
const prRows = prs.map((p) => {
  const full = api(`pulls/${p.number}`);
  const sha = full.head.sha;
  const comments = tryApi(`issues/${p.number}/comments?per_page=100`, []);
  const reviews = comments.filter((c) => /^Review by /.test(c.body));
  const last = reviews.filter((c) => c.body.includes(sha)).pop();
  const firstLine = last ? last.body.split("\n")[0] : "";
  const reviewState = !last ? "no" : /not yet at/.test(firstLine) ? "not-yet" : /pass at/.test(firstLine) ? "pass" : "no";
  const passed = reviewState === "pass";
  // The merge bot's own runs are not CI: it cancels all but the newest pending run of its concurrency group, and
  // the merge bot itself ignores checks named "merge bot" for the same reason. Counting them hid PRs from the reviewer.
  const checks = tryApi(`commits/${sha}/check-runs?per_page=100`, { check_runs: [] }).check_runs.filter(
    (c) => !/merge bot/i.test(c.name || ""),
  );
  const failed = checks.filter((c) => c.conclusion && !["success", "skipped", "neutral"].includes(c.conclusion)).length;
  const pending = checks.filter((c) => !c.conclusion).length;
  return {
    n: p.number,
    title: p.title,
    draft: full.draft,
    labels: labelNames(p),
    sha: sha.slice(0, 10),
    reviewPassAtHead: passed,
    reviewState,
    checks: checks.length ? (failed ? `failed:${failed}` : pending ? "pending" : "green") : "none",
    mergeable: full.mergeable,
    idleHours: hoursSince(p.updated_at),
  };
});
const awaitingReview = prRows.filter((p) => !p.draft && !p.reviewPassAtHead);
const reviewQueueFull = awaitingReview.length > reviewLimit;

// 4. Main CI
// Only a completed run that failed or timed out counts as red. Running, cancelled or unknown change nothing.
// Ask for the CI workflow's own runs: the merge bot's runs would otherwise fill the list.
const runs = tryApi("actions/workflows/ci.yml/runs?branch=main&per_page=10", null);
const ciRun = runs && runs.workflow_runs ? runs.workflow_runs.find((r) => r.conclusion !== "skipped") : null;
const mainCi = !ciRun
  ? "unknown"
  : !ciRun.conclusion
    ? "running"
    : ["failure", "timed_out"].includes(ciRun.conclusion)
      ? "red"
      : ciRun.conclusion === "success"
        ? "green"
        : ciRun.conclusion; // cancelled, neutral and so on: not red

// Board hygiene (foundation fix 2): the same checks as scripts/board/lint.mjs and stuck.mjs, run on the issues
// already read above, so the counts reach the Status comment every tick and a relapse shows up.
// stale-claim counts any status:in-progress task untouched for stale_hours, including interactive claims.
const hygieneLint = lintIssues(real.filter((i) => !i.pull_request));
const hygieneStale = findStuck({
  prs: [],
  issues: real.filter((i) => labelNames(i).includes("status:in-progress")),
  now: NOW,
  staleHours,
});
const lintByRule = {};
for (const p of hygieneLint) lintByRule[p.rule] = (lintByRule[p.rule] || 0) + 1;
const boardHygiene = {
  lintProblems: hygieneLint.length,
  lintByRule,
  lintNumbers: hygieneLint.slice(0, 15).map((p) => ({ n: p.number, rule: p.rule })),
  staleClaims: hygieneStale.length,
  staleClaimNumbers: hygieneStale.slice(0, 15).map((r) => r.number),
  mergedButOpen: mergedButOpen.length,
};

const snapshot = {
  time: new Date(NOW).toISOString(),
  boardHygiene,
  control: { ...control, source: settingsText !== null ? SETTINGS_PATH : null, pause, effectiveOn: on, stopAfterPassed, maxWorkers, workersLimit, reviewLimit, staleHours, problems },
  mainCi,
  counts: {
    ready: ready.length,
    inProgress: inProgress.length,
    stale: stale.length,
    openPrs: prRows.length,
    awaitingReview: awaitingReview.length,
    needsOwner: decisions.length,
  },
  slotsFree: on && !capReached ? Math.max(0, maxWorkers - inProgress.length) : 0,
  minutesCap, // TEMPORARY (decision 0025): null when no cap is configured
  reviewQueueFull,
  // The relapse alarm. IDLE means workers have nothing to do although slots are free.
  idleCheck: {
    eligibleReady: ready.length,
    inProgress: inProgress.length,
    slotsFree: on && !capReached ? Math.max(0, maxWorkers - inProgress.length) : 0,
    busyAreas: busyAreas.length,
    stalledAreas: stalledAreas.length,
    openAreas: openAreaRows.length,
    idle: on && !capReached && ready.length === 0 && Math.max(0, maxWorkers - inProgress.length) > 0, // a minutes cap stop is not idle
  },
  areaPlan: {
    newAreasAllowed: on && !capReached ? areaSlotsFree : 0,
    newAreasPerTick: NEW_AREAS_PER_TICK,
    maxOpenAreas: MAX_OPEN_AREAS,
    busy: busyAreas.map((x) => x.a.n),
    stalled: stalledAreas.map((x) => x.a.n),
    done: doneAreas.map((x) => x.a.n),
    candidates: areaCandidates.slice(0, 10).map((x) => ({ n: x.a.n, priority: x.a.priority, title: x.a.title })),
  },
  mergedButOpen,
  needsPc: needsPcTasks.map((r) => ({ n: r.n, title: r.title })),
  activeEpics,
  workPlan: { issue: plan ? WORK_PLAN_NUMBER : null, maxActiveEpics, activeAreas, areasCap, rejectedEpics },
  epicCandidates: epicCandidates.slice(0, 15).map((e) => ({ n: e.n, priority: e.priority, title: e.title })),
  epics: epicRows.map((e) => ({ n: e.n, title: e.title, status: e.status })),
  ignoredReady,
  ready,
  inProgress,
  otherInProgress: otherInProgress.map((r) => ({ n: r.n, title: r.title, idleHours: r.idleHours })),
  stale,
  areas,
  prs: prRows,
  needsOwner: decisions.map((d) => ({ n: d.n, title: d.title, idleHours: d.idleHours })),
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(snapshot, null, 2));
} else {
  const L = [];
  L.push(`Autopilot snapshot ${snapshot.time}`);
  L.push(`Settings: ${settingsText !== null ? SETTINGS_PATH : "MISSING"}; pause labels: ${pause.known ? (pause.stop ? "autopilot-stop SET" : pause.workers !== null ? "workers:" + pause.workers : "none") : "NOT READ"}; autopilot=${control.autopilot}${stopAfterPassed ? " (stop_after passed)" : ""}; effective: ${on ? "ON" : "OFF"}`);
  L.push(`max_workers=${maxWorkers} active_areas=${activeAreas} (cap ${areasCap}) max_active_epics=${maxActiveEpics} review_queue_limit=${reviewLimit} stale_hours=${staleHours} stop_after=${control.stop_after || "none"}`);
  for (const p of problems) L.push(`CONTROL PROBLEM: ${p}`);
  if (minutesCap) {
    L.push(minutesCap.line);
    if (minutesCap.refreshDue) L.push(`Minutes cache (planner only, ignore if you are a worker or the reviewer): replace the first line of the body of issue #${minutesCap.cacheIssue} with the next line, using gh api -X PATCH repos/${REPO}/issues/${minutesCap.cacheIssue} -f body=... and keep the rest of the body.`, cacheLine(minutesCap.cache));
  }
  L.push(`Main CI: ${mainCi}${mainCi === "red" ? " (RED)" : ""}. Slots free: ${snapshot.slotsFree}. Review queue: ${awaitingReview.length}${reviewQueueFull ? " (FULL, promote nothing new)" : ""}`);
  const ic = snapshot.idleCheck;
  L.push(`Idle check: eligible ready ${ic.eligibleReady}, in progress ${ic.inProgress}, free slots ${ic.slotsFree}, busy areas ${ic.busyAreas}, stalled areas ${ic.stalledAreas}, open areas ${ic.openAreas}${ic.idle ? ". IDLE: workers have nothing to do, start the Status comment with IDLE and name the cause" : ""}`);
  L.push(`Area slots: ${snapshot.areaPlan.newAreasAllowed} new area(s) may be opened this tick (at most ${NEW_AREAS_PER_TICK} per tick, ${MAX_OPEN_AREAS} open in total). Busy: ${busyAreas.map((x) => "#" + x.a.n).join(", ") || "none"}. Stalled (do not use a slot): ${stalledAreas.map((x) => "#" + x.a.n).join(", ") || "none"}. No open task (finished, or tasks not written yet: read the area issue before closing it in the Account step): ${doneAreas.map((x) => "#" + x.a.n).join(", ") || "none"}.`);
  L.push(`Areas that may be opened (hold a task a worker could start), best first: ${areaCandidates.slice(0, 10).map((x) => `#${x.a.n} p${x.a.priority}`).join(", ") || "none"}`);
  L.push(`Merged but still open, close them (only "Closes #N" lines count; interactive claims are listed, not closed): ${mergedButOpen.map((m) => `#${m.n} (PR ${m.pr}, ${m.status.replace("status:", "")}${m.interactive ? ", interactive claim" : ""})`).join(", ") || "none"}`);
  const bh = snapshot.boardHygiene;
  L.push(`Board hygiene: ${bh.lintProblems} lint problem(s)${bh.lintProblems ? ` (${Object.entries(bh.lintByRule).map(([r, c]) => `${r} ${c}`).join(", ")}; first: ${bh.lintNumbers.map((x) => "#" + x.n).join(", ")})` : ""}, ${bh.staleClaims} stale claim(s)${bh.staleClaims ? ` (${bh.staleClaimNumbers.map((n) => "#" + n).join(", ")})` : ""}, ${bh.mergedButOpen} merged but still open. Fix what you can this tick (blocked labels follow the Depends on list, close merged work) and copy these three counts into the Status comment${bh.lintProblems + bh.staleClaims + bh.mergedButOpen > 0 ? "; any non-zero count is a WARNING at the top of it" : ""}`);
  L.push(`Needs a PC (not for cloud workers): ${needsPcTasks.map((r) => "#" + r.n).join(", ") || "none"}`);
  L.push(`Active epics: ${activeEpics.length ? activeEpics.map((n) => "#" + n).join(", ") : "NONE (nothing is eligible, idle)"}`);
  L.push(`Work plan: ${plan ? "#" + WORK_PLAN_NUMBER + " (owned by the planner)" : "NOT READ, using the settings file active_epics"}`);
  for (const e of epicRows) L.push(`  #${e.n} ${e.status}: ${e.title}`);
  for (const r of rejectedEpics) L.push(`  REJECTED #${r.n}: ${r.why}`);
  L.push(`Epic candidates, best first (add to the plan only up to max_active_epics, see planner.md "Choosing epics"): ${epicCandidates.slice(0, 10).map((e) => `#${e.n} p${e.priority}`).join(", ") || "none"}`);
  L.push("", `Eligible ready tasks, unblocked, lowest priority first (${ready.length}); ${ignoredReady} other ready issues ignored (not under an active epic):`);
  for (const r of ready.slice(0, 15)) L.push(`  #${r.n} p${r.priority} ${r.size} ${r.area}: ${r.title}`);
  L.push("", `Autopilot tasks in progress (${inProgress.length}), idle hours:`);
  for (const r of inProgress) {
    const s = stale.find((x) => x.n === r.n);
    L.push(`  #${r.n} idle ${r.idleHours}h${s ? ` STALE, released ${s.releases} time(s)${s.releases >= 2 ? ": PARK IT" : ""}` : ""}: ${r.title}`);
  }
  L.push(`Other in progress (claimed by interactive threads, leave alone): ${otherInProgress.map((r) => "#" + r.n).join(", ") || "none"}`);
  L.push("", `Open PRs (${prRows.length}):`);
  for (const p of prRows) L.push(`  #${p.n} ${p.draft ? "draft" : "ready"} checks=${p.checks} review@head=${p.reviewState} labels=[${p.labels.join(",")}]: ${p.title}`);
  L.push("", `Area issues under active epics (${areas.length}):`);
  for (const a of areas) L.push(`  #${a.n} ${a.status} p${a.priority}: ${a.title}`);
  L.push("", `Needs the owner (${decisions.length}):`);
  for (const d of decisions) L.push(`  #${d.n}: ${d.title}`);
  console.log(L.join("\n"));
}
