// One function per foundation claim. Each returns { status: 'PASS' | 'FAIL', detail, extra }.
// A claim PASSES only when the evidence is there. Anything that cannot be read, or that looked at nothing, FAILS.
// Claims about fixes that are still being built FAIL today. That is correct, it is what "not done yet" looks like.
// This folder is a guardrail path (scripts/autopilot/): the owner merges changes to it by hand.
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pass, fail, needAtLeast, findIds, passesIn, isProtected, parseSettings, labelsAtMerge } from './lib.mjs';

const FIRST_CLAIM_DIR = 'scripts/autopilot/foundations-check';
const read = (root, p) => readFileSync(join(root, p), 'utf8');
const sample = (arr, n = 5) => arr.slice(0, n);

// ---------- data collection (cached per run, read only) ----------

async function mergedPrs(ctx, repo) {
  ctx.cache ??= {};
  const key = `merged:${repo}`;
  if (ctx.cache[key]) return ctx.cache[key];
  const closed = ctx.api.list(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc`, { maxPages: 10 });
  const merged = closed.filter((p) => p.merged_at).sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at)).slice(0, ctx.mergedLimit);
  const out = [];
  for (const p of merged) {
    const n = p.number;
    const comments = ctx.api.list(`repos/${repo}/issues/${n}/comments`);
    const fileRows = ctx.api.list(`repos/${repo}/pulls/${n}/files`);
    // A rename counts for both names: moving a guardrail file out of its folder is still touching it.
    const files = [...fileRows.map((f) => f.filename), ...fileRows.map((f) => f.previous_filename).filter(Boolean)];
    const events = ctx.api.list(`repos/${repo}/issues/${n}/events`);
    // Without the merged event we cannot place label changes before or after the merge: stop, the claims report "could not check".
    if (!events.some((e) => e.event === 'merged')) throw new Error(`${repo}#${n} has no merged event in its history, so its labels at merge time are unknown`);
    const commits = ctx.api.list(`repos/${repo}/pulls/${n}/commits`);
    const headSha = p.head.sha.toLowerCase();
    const checks = ctx.api.list(`repos/${repo}/commits/${headSha}/check-runs`, { key: 'check_runs' });
    out.push({
      number: n, title: p.title, body: p.body || '', headSha, mergedAt: p.merged_at, comments, files, events, commits, checks,
      labeledEver: new Set(events.filter((e) => e.event === 'labeled').map((e) => e.label?.name)),
      labelsAtMerge: labelsAtMerge(events),
    });
  }
  ctx.cache[key] = out;
  return out;
}

const botMerged = (pr) => pr.labelsAtMerge.has('ready-to-merge');

// Named misses of the pass-at-head rule that are accepted, so one old miss does not fail the claim for ever. Each entry names the PR, its head sha,
// the date it was accepted and why. The claim still prints it every time, and any other miss, or the same PR at another head sha, fails.
export const PASS_AT_HEAD_EXCEPTIONS = [
  {
    repo: 'Gnuminator/claude-workspace', number: 7, headSha: 'fc7a4cf6', accepted: '2026-12-05',
    reason: 'merged 2026-12-03 by the bot with no pass line at its final head sha; a research note only, found by this check and left as it is',
  },
];

// The reviewer name rule went live when the merge bot pins moved to claude-workspace PR 21:
// claude-workspace PR 23 merged 2026-12-05T13:00:33Z and m365 PR 747 merged 2026-12-05T13:00:40Z (the later one is used).
// Merges before this moment were made under the old rules, so they are not counted: old history must not make the claim fail for ever.
// Anything merged from this moment on must follow the rules. ctx.rulesLiveSince overrides it for tests only.
export const RULES_LIVE_SINCE = '2026-12-05T13:00:40Z';
const afterRulesLive = (ctx) => (pr) => Date.parse(pr.mergedAt) >= Date.parse(ctx.rulesLiveSince || RULES_LIVE_SINCE);

// Latest run per check name, ignoring the merge bot's own runs. OK = every latest one is success, skipped or neutral, and at least one succeeded.
export function ciGreen(checks) {
  const latest = new Map();
  for (const c of checks) {
    if (/^(merge( \/ Merge bot)?|Merge bot( \/ merge)?)$/i.test(c.name)) continue; // the bot's own job only, exact name: "no-merge-conflict-markers" must still count
    const t = Date.parse(c.completed_at || c.started_at || 0);
    const prev = latest.get(c.name);
    if (!prev || t >= prev.t) latest.set(c.name, { t, c });
  }
  const runs = [...latest.values()].map((x) => x.c);
  if (!runs.length) return { ok: false, why: 'no CI check runs at the head sha' };
  const bad = runs.filter((c) => !['success', 'skipped', 'neutral'].includes(c.conclusion));
  if (bad.length) return { ok: false, why: `check "${bad[0].name}" is ${bad[0].conclusion || bad[0].status}` };
  if (!runs.some((c) => c.conclusion === 'success')) return { ok: false, why: 'no check run succeeded' };
  return { ok: true };
}

// ---------- claims ----------

// 1. The bot only merges with a pass at the exact final head sha, posted before the merge, and green CI at that sha.
export async function mergePassAtHead(ctx) {
  const problems = [];
  const accepted = [];
  let seen = 0;
  for (const repo of ctx.repos) {
    for (const pr of (await mergedPrs(ctx, repo)).filter(botMerged)) {
      seen++;
      const good = pr.comments.some(
        // updated_at too: a pass edited after the merge to name the head sha is not a review before the merge
        (c) => Date.parse(c.created_at) < Date.parse(pr.mergedAt) && Date.parse(c.updated_at || c.created_at) < Date.parse(pr.mergedAt) && passesIn(c.body).some((p) => p.sha === pr.headSha),
      );
      const waived = !good && PASS_AT_HEAD_EXCEPTIONS.find((e) => e.repo === repo && e.number === pr.number && pr.headSha.startsWith(e.headSha));
      if (waived) accepted.push(`${repo}#${pr.number} (accepted ${waived.accepted}: ${waived.reason})`);
      else if (!good) problems.push(`${repo}#${pr.number}: no pass line at head ${pr.headSha.slice(0, 8)} before the merge`);
      const ci = ciGreen(pr.checks);
      if (!ci.ok) problems.push(`${repo}#${pr.number}: CI not green at head (${ci.why})`);
    }
  }
  const vac = needAtLeast(seen, 5, 'bot merged PRs');
  if (vac) return vac;
  const note = accepted.length ? `. Accepted historic exception, still visible: ${accepted.join('; ')}` : '';
  return problems.length ? fail(`${problems.length} problem(s) in ${seen} bot merged PRs${note}`, sample(problems)) : pass(`${seen} bot merged PRs, each with a pass at its final head sha before the merge and green CI${note}`);
}

// 2. Reviewer name rule (audit fix 4): the pass names a full session id that is not an author id, and the PR names at least one author id.
export async function reviewerNameRule(ctx) {
  const problems = [];
  let seen = 0;
  for (const repo of ctx.repos) {
    for (const pr of (await mergedPrs(ctx, repo)).filter(botMerged).filter(afterRulesLive(ctx))) {
      seen++;
      const authors = new Set([...findIds(pr.body), ...pr.commits.flatMap((c) => findIds(c.commit?.message))]);
      const found = pr.comments.flatMap((c) => passesIn(c.body)).find((p) => p.sha === pr.headSha);
      if (!found) continue; // claim 1 reports this
      const reviewerIds = findIds(found.name);
      if (!reviewerIds.length) problems.push(`${repo}#${pr.number}: reviewer name "${found.name.slice(0, 40)}" has no full session id`);
      else if (!authors.size) problems.push(`${repo}#${pr.number}: PR names no author session id, so independence cannot be shown`);
      else if (reviewerIds.some((id) => id.split('_')[1].length < 20)) problems.push(`${repo}#${pr.number}: reviewer id is too short to be a full session id`);
      // a truncated author id still counts as the author
      else if (reviewerIds.some((id) => [...authors].some((a) => a.startsWith(id) || id.startsWith(a)))) problems.push(`${repo}#${pr.number}: reviewer is also an author`);
    }
  }
  const since = ctx.rulesLiveSince || RULES_LIVE_SINCE;
  const vac = needAtLeast(seen, 5, `bot merged PRs since the rules went live (${since})`);
  if (vac) return vac;
  return problems.length
    ? fail(`${problems.length} of ${seen} bot merged PRs since ${since} break the reviewer name rule`, sample(problems))
    : pass(`${seen} bot merged PRs since ${since}, each reviewed under a full session id that is not an author`);
}

// 3. Guardrail paths are merged by hand: the PR never carried ready-to-merge (the bot cannot merge without it).
// Limit, stated in the output: all merges use one GitHub login, so this cannot prove it was the owner who pressed merge.
export async function guardrailHandMerge(ctx) {
  const list = ctx.protectedList;
  if (!list || !list.length) return fail('could not read the protected-paths list from the merge bot caller');
  if (!ctx.wsProtected || !ctx.wsProtected.length) return fail('could not read the protected-paths list of the shared repo merge bot caller');
  const problems = [];
  let seen = 0;
  let unlabelled = 0;
  let exempt = 0;
  for (const repo of ctx.repos) {
    const repoList = repo === ctx.repos[0] ? list : ctx.wsProtected;
    for (const pr of await mergedPrs(ctx, repo)) {
      if (!pr.files.some((f) => isProtected(f, repoList))) continue;
      if ((ctx.exemptions?.[repo] || []).includes(pr.number)) { exempt++; continue; }
      seen++;
      // The bot cannot merge without ready-to-merge, so its absence is the evidence. The needs-owner label is the reviewer's convention
      // and older hand merges lack it, so a missing label is counted, not failed.
      if (pr.labelsAtMerge.has('ready-to-merge')) problems.push(`${repo}#${pr.number}: touches a guardrail path and carried ready-to-merge when it merged (the bot merged it)`);
      if (!pr.labeledEver.has('needs-owner')) unlabelled++;
    }
  }
  const vac = needAtLeast(seen, 1, 'guardrail PRs in the window');
  if (vac) return vac;
  const tail = `${unlabelled} of ${seen} never carried needs-owner; ${exempt} known pre-guardrail merge(s) skipped (floor.json); cannot prove who pressed merge: one shared login`;
  return problems.length
    ? fail(`${problems.length} problem(s) in ${seen} guardrail PRs. ${tail}`, sample(problems))
    : pass(`${seen} guardrail PRs, none marked ready-to-merge. ${tail}`);
}

// 4. Every sha pin points at main. Reuses scripts/check-workflow-pins.mjs for this repo, and the same check for the other repo's workflows.
export async function pinsOnMain(ctx) {
  const problems = [];
  let pins = 0;
  const check = (pin, where) => {
    pins++;
    const key = `${pin.repo}@${pin.ref}`;
    ctx.pinCache ??= new Map();
    if (!ctx.pinCache.has(key)) ctx.pinCache.set(key, ctx.checkPin(pin));
    const res = ctx.pinCache.get(key);
    if (res.state !== 'ok') problems.push(`${where}: ${pin.repo}@${pin.ref.slice(0, 12)} ${res.state === 'unknown' ? 'could not be checked' : 'is not on main'} (${res.detail})`);
  };
  const dirs = ['.github/workflows', '.github/actions'];
  for (const d of dirs) for (const f of walk(join(ctx.root, d), /\.ya?ml$/)) for (const pin of ctx.findPins(readFileSync(f, 'utf8'), relative(ctx.root, f))) check(pin, `${ctx.repos[0]}:${pin.file}:${pin.line}`);
  for (const f of ctx.wsWorkflowFiles()) for (const pin of ctx.findPins(f.text, f.path)) check(pin, `${ctx.repos[1]}:${pin.file}:${pin.line}`);
  const vac = needAtLeast(pins, 2, 'sha pins');
  if (vac) return vac;
  return problems.length ? fail(`${problems.length} of ${pins} sha pins are not on main`, sample(problems)) : pass(`${pins} sha pins, all on main`);
}

// 5. This script and its test live under a protected path, and the wrapper test is wired into preflight's test run.
export async function checkIsProtected(ctx) {
  const list = ctx.protectedList;
  if (!list) return fail('could not read the protected-paths list');
  const readme = read(ctx.root, 'docs/autopilot/README.md');
  // The whole list is compared, not just our folder: dropping workflows or preflight from the bot's list would disarm claims 3, 5 and 6.
  const required = ['.github/workflows/', '.github/actions/', 'scripts/preflight.sh', 'scripts/secret-scan.mjs', 'scripts/autopilot/', 'docs/autopilot/README.md', 'docs/autopilot/stop-rules.md', 'docs/autopilot/settings.yml'];
  const must = [...required, `${FIRST_CLAIM_DIR}/run.mjs`, `${FIRST_CLAIM_DIR}/claims.mjs`, `${FIRST_CLAIM_DIR}/floor.json`, `${FIRST_CLAIM_DIR}/selftest.mjs`];
  const problems = must.filter((p) => !(required.includes(p) ? list.includes(p) : isProtected(p, list))).map((p) => `${p} is not under a protected path`);
  if (!readme.includes('`scripts/autopilot/`')) problems.push('docs/autopilot/README.md rule 3 no longer lists scripts/autopilot/');
  const wrapper = 'tests/foundations-check.test.mjs';
  if (!existsSync(join(ctx.root, wrapper))) problems.push(`${wrapper} is missing, so preflight would not run the self test`);
  else if (!/^import\s+['"]\.\.\/scripts\/autopilot\/foundations-check\/selftest\.mjs['"];?\s*$/m.test(read(ctx.root, wrapper))) problems.push(`${wrapper} has no real import line for the self test (a comment does not count)`);
  const pre = existsSync(join(ctx.root, 'scripts/preflight.sh')) ? read(ctx.root, 'scripts/preflight.sh') : '';
  if (!/node --test \$\(find tests -name '\*\.test\.mjs'/.test(pre)) problems.push('scripts/preflight.sh no longer runs every tests/*.test.mjs file');
  return problems.length ? fail('the check could be edited or skipped without a hand merge', problems) : pass('script, floor and self test are under scripts/autopilot/ (hand merge only); the wrapper test imports the self test');
}

// 6. Q2 = A: validators and reviewer.md are protected.
export async function checksProtected(ctx) {
  const list = ctx.protectedList;
  if (!list) return fail('could not read the protected-paths list');
  const need = ['content/validate.py', 'content/validate_kb.py', 'docs/autopilot/reviewer.md'];
  const missing = need.filter((p) => !isProtected(p, list));
  return missing.length ? fail(`not protected yet (decision Q2 = A, fix 8): ${missing.join(', ')}`) : pass('validators and reviewer.md are guardrail paths');
}

// 7. Test count floor: deleting a test file is caught. The floor lives in floor.json, in the protected folder.
export async function testFloor(ctx) {
  const floor = JSON.parse(read(ctx.root, `${FIRST_CLAIM_DIR}/floor.json`));
  const js = walk(join(ctx.root, 'tests'), /\.test\.mjs$/).length;
  const py = walk(join(ctx.root, 'content', 'tests'), /^test_.*\.py$/).length;
  const problems = [];
  if (js < floor.jsTestFiles) problems.push(`tests/ has ${js} test files, the floor is ${floor.jsTestFiles}`);
  if (py < floor.pyTestFiles) problems.push(`content/tests/ has ${py} test files, the floor is ${floor.pyTestFiles}`);
  // Emptying a test file keeps the file count, so test cases are counted too (test( and it( calls at the start of a line).
  const caseFiles = [...walk(join(ctx.root, 'tests'), /\.test\.mjs$/), join(ctx.root, FIRST_CLAIM_DIR, 'selftest.mjs')].filter((f) => existsSync(f));
  const cases = caseFiles.reduce((n, f) => n + (readFileSync(f, 'utf8').match(/^\s*(?:test|it)\(/gm) || []).length, 0);
  const pyCases = walk(join(ctx.root, 'content', 'tests'), /^test_.*\.py$/).reduce((n, f) => n + (readFileSync(f, 'utf8').match(/^\s*def test_/gm) || []).length, 0);
  if (!(pyCases >= (floor.pyTestCases ?? Infinity))) problems.push(`content/tests/ has ${pyCases} Python test cases, the floor is ${floor.pyTestCases}`);
  if (!(cases >= (floor.jsTestCases ?? Infinity))) problems.push(`tests/ and the self test have ${cases} test cases, the floor is ${floor.jsTestCases}`);
  if (!(floor.jsTestFiles >= 36 && floor.pyTestFiles >= 3 && floor.jsTestCases >= 316 && floor.pyTestCases >= 90)) problems.push('floor.json was lowered below the values it had when it was created (36 files, 3 Python files, 316 test cases)');
  return problems.length ? fail('a test file or test case is gone, or the floor was lowered', problems) : pass(`${js} JS and ${py} Python test files and ${cases} JS test cases, at or above the floor (${floor.jsTestFiles}, ${floor.pyTestFiles}, ${floor.jsTestCases}); raise the floor in a hand merged PR when you add tests`);
}

// 8. Minutes cap (fix 5, decision 0025): settings.yml carries `actions_minutes_plan` and `actions_minutes_cap_percent`
// (the cap is the plan times the percent) and this month's use is under it. Both lines missing means no cap.
export async function minutesCap(ctx) {
  const s = parseSettings(read(ctx.root, 'docs/autopilot/settings.yml'));
  const plan = Number(s.actions_minutes_plan);
  const percent = Number(s.actions_minutes_cap_percent);
  if (!Number.isFinite(plan) || plan <= 0 || !Number.isFinite(percent) || percent <= 0) return fail('docs/autopilot/settings.yml has no actions_minutes_plan and actions_minutes_cap_percent, so nothing stops the autopilot using up the 2,000 minutes (fix 5 not built)');
  if (plan > 2000) return fail(`actions_minutes_plan is ${plan}, above the 2,000 minute GitHub Free plan, so the cap is too high`);
  if (percent > 80) return fail(`actions_minutes_cap_percent is ${percent}, above the 80 percent that decision 0025 decided, so the buffer is gone`);
  const cap = (plan * percent) / 100;
  const used = await ctx.minutesUsed();
  if (!Number.isFinite(used)) return fail('could not work out the minutes used this month');
  if (used <= 0) return fail('0 minutes used this month is not believable for a repo with a CI history: the usage data was not read');
  const source = ctx.minutesSource ? `, ${ctx.minutesSource}` : '';
  return used <= cap ? pass(`${used} minutes used this month, cap ${cap}${source}`) : fail(`${used} minutes used this month, over the cap of ${cap}${source}`);
}

// 9. No stuck tasks, no stale review passes, no idle PRs (stuck.mjs), and merged PRs left no open issue behind.
export async function stuckTasks(ctx) {
  const rows = await ctx.stuckRows();
  const problems = rows.map((r) => `${r.kind} #${r.number} (${r.ageHours} h) ${String(r.detail).slice(0, 60)}`);
  const open = new Set((await ctx.openIssueNumbers()));
  for (const pr of await mergedPrs(ctx, ctx.repos[0])) {
    for (const m of pr.body.matchAll(/\b(?:closes|fixes|resolves)\s+#(\d+)/gi)) {
      if (open.has(Number(m[1]))) problems.push(`issue #${m[1]} is still open but PR #${pr.number} merged and says it closes it`);
    }
  }
  return problems.length ? fail(`${problems.length} stuck item(s)`, sample(problems, 8)) : pass('nothing stuck, no issue left open by a merged PR');
}

// 10. Board lint: open issues have the shape the planner needs (lint.mjs). Reported as one claim.
export async function boardLint(ctx) {
  const problems = await ctx.lintProblems();
  const vac = problems === null ? fail('could not read the open issues') : null;
  if (vac) return vac;
  return problems.length ? fail(`${problems.length} board lint problem(s)`, sample(problems.map((p) => `#${p.number} ${p.rule}: ${p.text}`), 6)) : pass('board lint clean');
}

// 11. The daily brief doc points at the control issue that exists and has the merge check. Limit: this reads the doc, not the stored prompt, and cannot prove a brief was posted.
export async function dailyBriefDoc(ctx) {
  const text = ctx.wsFile('docs/daily-brief.md');
  if (text == null) return fail('could not read docs/daily-brief.md in the shared repo');
  const problems = [];
  // A mention of #99 is fine only when the word retired describes #99 itself ("#99 was retired", "retired the control issue #99").
  // Take those phrases out; if #99 is still there, the doc reads it. "Read #99 every morning. Item 4 is retired." is not excused.
  const withoutRetired = text
    .replace(/#99\s+(?:was|is|has been|got)\s+retired/gi, '')
    .replace(/retired\s+(?:the\s+)?(?:control\s+)?(?:issue\s+)?#99\b/gi, '');
  if (/#99\b/.test(withoutRetired)) problems.push('docs/daily-brief.md still reads the retired control issue #99');
  if (!/#593\b/.test(text)) problems.push('docs/daily-brief.md does not name the work plan issue #593');
  if (!/Merge check/.test(text)) problems.push('docs/daily-brief.md has no merge check');
  return problems.length ? fail('the brief doc is out of date (fix 3)', problems) : pass('brief doc reads #593 and has the merge check (doc only: a real post is not proven here)');
}

// 12. Scheduled workflows really run. Merge bot cron is every 3 hours, branch cleanup daily.
export async function scheduledWorkflowsRun(ctx) {
  // Only the hub has schedule triggers (cron lines in merge-bot.yml and branch-cleanup.yml). The shared repo holds reusable workflows only.
  // A single recent run hides gaps, so the merge bot is judged on a whole day: its cron is every 3 hours (8 a day), at least 6 must show.
  const repo = ctx.repos[0];
  const scheduleRuns = ctx.api.list(`repos/${repo}/actions/runs?event=schedule`, { key: 'workflow_runs', maxPages: 3 });
  // GitHub's own scheduler is best effort (5 Dec: 3 of about 6 runs in 18 hours). A Cloudflare Worker (decision 0027) starts the same
  // workflows with workflow_dispatch at fixed times. Every dispatch uses the owner's login, so a Worker run is told apart by its clock:
  // merge bot at minute 7 of every third UTC hour, branch cleanup at 04:37Z, each created within 10 minutes of that time.
  const dispatchRuns = ctx.api.list(`repos/${repo}/actions/runs?event=workflow_dispatch`, { key: 'workflow_runs', maxPages: 3 });
  const onWorkerClock = (r) => {
    const d = new Date(r.created_at);
    const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (r.name === 'Merge bot') { const slot = Math.floor(d.getUTCHours() / 3) * 180 + 7; return mins >= slot && mins - slot <= 10; }
    if (r.name === 'Branch cleanup') return mins >= 4 * 60 + 37 && mins - (4 * 60 + 37) <= 10;
    return false;
  };
  const runs = [...scheduleRuns, ...dispatchRuns.filter(onWorkerClock)];
  // Only runs that finished with success count as "fired": a run that fails at once is not the workflow working.
  const times = (name) => runs.filter((r) => r.name === name && r.conclusion === 'success').map((r) => Date.parse(r.created_at)).sort((a, b) => b - a);
  const problems = [];
  // The Worker's GitHub token expires. The date is written in settings.yml (schedule_token_expires) and must be at least 14 days away.
  const expires = Date.parse(parseSettings(read(ctx.root, 'docs/autopilot/settings.yml')).schedule_token_expires);
  if (!Number.isFinite(expires)) problems.push('docs/autopilot/settings.yml has no valid schedule_token_expires date for the Worker token');
  else if (expires - ctx.now < 14 * 24 * 36e5) problems.push(`the Worker's GitHub token expires on ${new Date(expires).toISOString().slice(0, 10)}, less than 14 days away or already past`);
  // One count per 3 hour slot: a GitHub run (minute 17) and a Worker run (minute 7) in the same slot are one slot covered, not two.
  const day = new Set(times('Merge bot').filter((t) => ctx.now - t <= 24 * 36e5).map((t) => Math.floor(t / 108e5))).size;
  if (day < 6) problems.push(`${repo}: ${day} scheduled "Merge bot" run(s) in the last 24 h, expected about 8 (cron every 3 hours), need at least 6`);
  // Branch cleanup is daily at 04:17Z: the newest run must be from the most recent 04:17Z or later, with 3 hours of slack for GitHub delays.
  const d = new Date(ctx.now);
  let due = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 4, 17);
  if (due > ctx.now) due -= 24 * 36e5;
  const lastCleanup = times('Branch cleanup')[0];
  const mustBeAfter = ctx.now - due > 3 * 36e5 ? due : due - 24 * 36e5; // inside the slack window, yesterday's run is the one that must exist
  if (!lastCleanup) problems.push(`${repo}: no successful scheduled "Branch cleanup" run found`);
  else if (lastCleanup < mustBeAfter) problems.push(`${repo}: no successful scheduled "Branch cleanup" run since ${new Date(mustBeAfter).toISOString().slice(0, 16)}Z`);
  return problems.length ? fail('scheduled workflows are not firing as scheduled (fix 6)', problems) : pass(`${day} scheduled merge bot runs in the last 24 h, and branch cleanup ran on schedule`);
}

// 13. "Verified" is enforced: a record labelled checked-against-docs whose checker is its own author must be rejected by the validator,
// and the same record with a different checker must be accepted (so we know it was the author rule that rejected it).
export async function verifiedRule(ctx) {
  const dir = mkdtempSync(join(tmpdir(), 'fc-verified-'));
  try {
    cpSync(join(ctx.root, 'content'), join(dir, 'content'), { recursive: true });
    const kbDir = join(dir, 'content', 'kb', 'knowledge');
    const file = readdirSync(kbDir).filter((f) => f.endsWith('.json')).sort()[0];
    if (!file) return fail('no knowledge record to probe with');
    const rec = JSON.parse(readFileSync(join(kbDir, file), 'utf8'));
    const author = rec.authors?.[0];
    if (!author) return fail('probe record has no author');
    // Three cases on the same record. The control has an independent checker AND a ledger entry by that checker, so it must pass.
    // The other two each break exactly one thing: the checker is the author, or the ledger entry is missing.
    const today = new Date().toISOString().slice(0, 10); // the validator refuses dates in the future
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const auditDir = join(dir, 'content', 'audits');
    const recordRef = `knowledge/${rec.id}`;
    // The audit entry carries a hash of the record as read, made by the validator's own function so the two cannot drift.
    const hashed = spawnSync('python3', ['-I', '-c', 'import sys,json;sys.path.insert(0,sys.argv[1]);import validate_kb;print(validate_kb.record_hash(json.load(open(sys.argv[2]))))', join(ctx.root, 'content'), join(kbDir, file)], { encoding: 'utf8' });
    const recordSha256 = (hashed.stdout || '').trim() || '0'.repeat(64);
    const writeAudit = (auditor) => writeFileSync(join(auditDir, 'probe-audit.json'), JSON.stringify({
      schema: 'audit/1', type: 'audit', id: 'probe-audit', batch: 'probe', auditor, date: today, commit: 'a'.repeat(40),
      sampleRule: 'probe, whole batch of one', batchSize: 1,
      records: [{ record: recordRef, judgment: 'ok', recommendedLabel: 'checked-against-docs', reasoning: 'probe', recordSha256 }],
    }, null, 2));
    const verify = (checker, withLedger) => {
      mkdirSync(auditDir, { recursive: true });
      rmSync(join(auditDir, 'probe-audit.json'), { force: true });
      if (withLedger) writeAudit(checker);
      writeFileSync(join(kbDir, file), JSON.stringify({ ...rec, trust: { label: 'checked-against-docs', checkedOn: today, checkedBy: checker, method: 'probe', nextReview: tomorrow } }, null, 2));
      return spawnSync('python3', ['-I', join(ctx.root, 'content', 'validate_kb.py'), join(dir, 'content')], { encoding: 'utf8' });
    };
    const independent = { kind: 'agent', ref: 'probe independent checker session_0123456789ABCDEF that wrote nothing' };
    const control = verify(independent, true);
    if (control.status !== 0) return fail('probe control failed: a record with a different checker and a ledger entry was rejected, so this probe cannot tell', sample(String(control.stdout + control.stderr).split('\n').filter(Boolean), 3));
    const own = verify({ ...author }, true);
    if (own.status === 0) return fail('the validator accepts checked-against-docs when the checker is the author (fix 7 not built)');
    const noLedger = verify(independent, false);
    if (noLedger.status === 0) return fail('the validator accepts checked-against-docs with no audit ledger entry (fix 7 not built)');
    return pass('the validator rejects a self checked record and one with no ledger entry, and accepts an independent checker with a ledger entry');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 14. A decision that is still PROPOSED must not be cited as if decided.
export async function proposedDecisionsCited(ctx) {
  const dir = join(ctx.root, 'docs', 'decisions');
  const proposed = readdirSync(dir).filter((f) => /^\d{4}-.*\.md$/.test(f)).filter((f) => /^Status:\s*PROPOSED/im.test(readFileSync(join(dir, f), 'utf8')));
  const files = [...walk(ctx.root, /\.md$/), ...walk(join(ctx.root, '.github'), /\.(ya?ml|md)$/), ...walk(join(ctx.root, 'content'), /\.(md|json|py)$/), ...walk(join(ctx.root, 'scripts'), /\.(mjs|sh)$/)];
  const problems = [];
  for (const f of proposed) {
    const num = f.slice(0, 4);
    const re = new RegExp(`decision\\s+${num}\\b|decisions/${num}-`, 'i');
    const citers = files.filter((p) => !p.endsWith(f) && !p.includes(`${FIRST_CLAIM_DIR}/`) && re.test(readFileSync(p, 'utf8'))).map((p) => relative(ctx.root, p));
    if (citers.length) problems.push(`decision ${num} is PROPOSED but cited in ${citers.length} file(s), e.g. ${citers[0]}`);
  }
  return problems.length ? fail('proposed decisions are cited as if decided', problems) : pass(`${proposed.length} proposed decision(s), none cited elsewhere`);
}

// 15. The shared repo has a secret scan in its CI (fix 11).
export async function sharedRepoHasSecretScan(ctx) {
  const files = ctx.wsWorkflowFiles();
  const vac = needAtLeast(files.length, 1, 'workflow files in the shared repo');
  if (vac) return vac;
  return files.some((f) => /secret-scan|secret_scan/i.test(f.text)) ? pass('a shared repo workflow runs a secret scan') : fail('no shared repo workflow runs a secret scan (fix 11 not built)');
}

export const CLAIMS = [
  ['merge-pass-at-head', 'Bot merges only with a pass at the final head sha, posted before the merge, and green CI', mergePassAtHead],
  ['reviewer-name-rule', 'Reviewer is a full session id that is not an author', reviewerNameRule],
  ['guardrail-hand-merge', 'Guardrail path PRs were never queued for the bot', guardrailHandMerge],
  ['pins-on-main', 'Every workflow sha pin, in both repos, is on main', pinsOnMain],
  ['check-is-protected', 'This check and its self test sit under a hand merge only path', checkIsProtected],
  ['checks-protected', 'Validators and reviewer.md are guardrail paths', checksProtected],
  ['test-floor', 'No test file has been deleted', testFloor],
  ['minutes-cap', 'A minutes cap exists and is respected', minutesCap],
  ['no-stuck-tasks', 'No stuck tasks, stale passes or leftover issues', stuckTasks],
  ['board-lint', 'Open issues have the shape the planner needs', boardLint],
  ['daily-brief-doc', 'Daily brief doc reads #593 and has the merge check', dailyBriefDoc],
  ['scheduled-workflows-run', 'Scheduled workflows fire', scheduledWorkflowsRun],
  ['verified-rule', 'A self checked record cannot be labelled verified', verifiedRule],
  ['proposed-decisions', 'No PROPOSED decision is cited as decided', proposedDecisionsCited],
  ['shared-repo-secret-scan', 'The shared repo runs a secret scan', sharedRepoHasSecretScan],
];

// What this script cannot prove. Printed under the results so nobody reads PASS as more than it is.
export const NOT_COVERED = [
  'Who pressed merge on a guardrail PR (one shared login).',
  'Whether the daily brief was actually posted, or what the stored prompt says (a scheduled task cannot be read from here).',
  'Whether the scheduled autopilot tasks are enabled or disabled.',
  'The real GitHub billing number (only the Actions API sum is used) and what GitHub does at zero minutes.',
  'Branch protection, Actions permissions and billing pages (not reachable with the API token).',
  'Whether a reviewer really read the PR. A name and a sha are checked, reading is not.',
  'Who wrote a pass comment: every session uses one GitHub login, so a pass written by the PR author itself looks the same as a reviewer pass.',
  'Whether the validator rejects every kind of self verification. The probe tries one author with an exact copy.',
  'Which checks CI must run: a green CI means the checks that exist are green, not that the right ones exist.',
];

// ---------- local helpers ----------

export function walk(dir, re) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (name === '.git' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, re));
    else if (re.test(name)) out.push(p);
  }
  return out;
}
