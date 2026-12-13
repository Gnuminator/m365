// Self test of the foundations check: for every claim, a good case that must PASS and broken cases that must FAIL.
// The point is to catch a claim that passes when the thing it guards is broken. No network, no GitHub.
// Run by preflight through tests/foundations-check.test.mjs. This folder is a guardrail path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as C from './claims.mjs';
import { runClaims, formatRows, parseArgs, buildContext } from './run.mjs';
import { passesIn, findIds, protectedPathsFrom, isProtected, parseSettings, labelsAtMerge } from './lib.mjs';
import { scanText, loadStrings, scanMirror, runGoPublic } from './go-public.mjs';

const REAL_ROOT = resolve(fileURLToPath(import.meta.url), '..', '..', '..', '..');
const SHA = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const AUTHOR = 'session_01AuthorAuthorAuthor1234';
const REVIEWER = 'session_01ReviewerReviewer123456';

// ---------- fakes ----------

function pr(over = {}) {
  const base = {
    number: 1, title: 't', body: `by ${AUTHOR}`, head: { sha: SHA }, merged_at: '2026-12-05T10:00:00Z', state: 'closed',
    comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer ${REVIEWER}: pass at ${SHA}. Findings: none open.` }],
    files: [{ filename: 'docs/x.md' }],
    events: [{ event: 'labeled', label: { name: 'ready-to-merge' } }],
    commits: [{ commit: { message: `work\n\n${AUTHOR}` } }],
    checks: [{ name: 'preflight', status: 'completed', conclusion: 'success', completed_at: '2026-12-05T08:00:00Z' }],
  };
  return { ...base, ...over };
}

function fakeApi(prsByRepo) {
  const find = (path) => {
    for (const [repo, prs] of Object.entries(prsByRepo)) {
      if (!path.startsWith(`repos/${repo}/`)) continue;
      if (/\/pulls\?state=closed/.test(path)) return prs;
      const m = /\/(?:pulls|issues)\/(\d+)\/(comments|files|events|commits)/.exec(path);
      if (m) {
        const p = prs.find((x) => x.number === Number(m[1]));
        // Real GitHub always has a merged event for a merged PR: the fakes add one unless the test supplies its own.
        if (m[2] === 'events' && !p.events.some((e) => e.event === 'merged') && !p.noMergedEvent) return [...p.events, { id: 9999, event: 'merged', created_at: p.merged_at }];
        return p[m[2]];
      }
      const c = /commits\/([0-9a-f]{40})\/check-runs/.exec(path);
      if (c) return prs.find((p) => p.head.sha === c[1]).checks;
    }
    throw new Error(`fake api has no answer for ${path}`);
  };
  return { get: find, list: (path) => find(path) };
}

const ctxFor = (prsByRepo, extra = {}) => ({
  repos: ['o/hub', 'o/ws'], mergedLimit: 60, now: Date.parse('2026-12-05T12:00:00Z'),
  api: fakeApi(prsByRepo),
  protectedList: ['.github/workflows/', 'scripts/autopilot/', 'docs/autopilot/README.md'],
  wsProtected: ['.github/workflows/'],
  rulesLiveSince: '2000-01-01T00:00:00Z', // the fixtures merge on 5 Dec 10:xx, before the real cutoff; the cutoff itself has its own tests
  ...extra,
});

const many = (n, over = {}) => Array.from({ length: n }, (_, i) => pr({ number: i + 1, merged_at: `2026-12-05T10:${String(59 - i).padStart(2, '0')}:00Z`, head: { sha: String(i % 10).repeat(40) }, comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer ${REVIEWER}: pass at ${String(i % 10).repeat(40)}. Findings: none open.` }], ...over }));
// Each PR gets a head sha from its number so check runs are found per PR.
const uniq = (n, over = {}) => many(n, over).map((p, i) => {
  const sha = String(i).padStart(2, '0').repeat(20);
  return { ...p, head: { sha }, comments: over.comments ? over.comments(sha) : [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer ${REVIEWER}: pass at ${sha}. Findings: none open.` }] };
});

// ---------- helpers ----------

test('passesIn needs the exact whole line with a full sha', () => {
  assert.equal(passesIn(`Reviewed by x: pass at ${SHA}. Findings: none open.`).length, 0, 'the line must start with "Review by "');
  assert.equal(passesIn(`Note\nReview by x: pass at ${SHA}. Findings: none open.`).length, 1, 'any whole line of a comment counts, as in the bot');
  assert.equal(passesIn(`Review by reviewer x: pass at ${SHA}. Findings: none open.`).length, 1);
  assert.equal(passesIn(`Review by reviewer x: pass at ${SHA}. Findings: none open. and more`).length, 0, 'text after the verdict hides the pass from the bot');
  assert.equal(passesIn(`Review by reviewer x: pass at ${SHA.slice(0, 12)}. Findings: none open.`).length, 0, 'short sha is not a pass');
  assert.equal(passesIn(`Review by reviewer x: not yet at ${SHA}. Findings: a.`).length, 0);
});

test('findIds finds session and thread ids only', () => {
  assert.deepEqual(findIds(`a ${AUTHOR} b cmsg_01ABCDEFGHIJKL c session_short`).sort(), [AUTHOR, 'cmsg_01ABCDEFGHIJKL'].sort());
});

test('protected path helpers', () => {
  const y = 'x:\n  protected-paths: |\n    a/\n    b.txt\n  next: 1\n';
  assert.deepEqual(protectedPathsFrom(y), ['a/', 'b.txt']);
  assert.equal(protectedPathsFrom('nothing'), null);
  assert.ok(isProtected('a/c/d', ['a/']));
  assert.ok(!isProtected('b.txt.bak', ['b.txt']));
  assert.deepEqual(parseSettings('# c\nk: 5  # note\n'), { k: '5' });
});

test('ciGreen: only a latest success counts', () => {
  const ok = { name: 'x', conclusion: 'success', completed_at: '2026-01-01T00:00:00Z' };
  assert.ok(C.ciGreen([ok]).ok);
  assert.ok(!C.ciGreen([]).ok, 'no checks is not green');
  assert.ok(!C.ciGreen([{ ...ok, conclusion: 'failure' }]).ok);
  assert.ok(!C.ciGreen([ok, { ...ok, completed_at: '2026-01-02T00:00:00Z', conclusion: 'cancelled' }]).ok, 'a newer cancelled run replaces an older success');
  assert.ok(C.ciGreen([{ ...ok, completed_at: '2026-01-01T00:00:00Z', conclusion: 'failure' }, { ...ok, completed_at: '2026-01-02T00:00:00Z' }]).ok, 'a newer success replaces an older failure');
  assert.ok(!C.ciGreen([{ ...ok, conclusion: 'skipped' }]).ok, 'only skipped checks is not green');
  assert.ok(C.ciGreen([ok, { name: 'Merge bot', conclusion: 'failure', completed_at: '2026-01-03T00:00:00Z' }]).ok, 'the bot own run is ignored');
});

// ---------- the cutoff for claims 1 and 2 ----------

test('rules-live cutoff: old merges are not counted, new bad merges still fail, and too few new merges prove nothing', async () => {
  const cutoff = '2026-12-05T10:30:00Z'; // fixtures merge 10:59 down to 10:54 for 6 PRs
  const goodAll = uniq(6);
  // pass-at-head has NO cutoff: an old miss still fails, unless it is the one named, dated exception
  const old = uniq(1, { merged_at: '2026-12-05T10:00:00Z', comments: () => [] }).map((p) => ({ ...p, number: 99, merged_at: '2026-12-05T10:00:00Z' }));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': [...goodAll, ...old], 'o/ws': [] }, { rulesLiveSince: '2026-12-05T12:00:00Z' }))).status, 'FAIL', 'an old miss fails even with a late cutoff: that cutoff belongs to the name rule only');
  const named = { ...old[0], number: 7, head: { sha: 'fc7a4cf6' + 'c'.repeat(32) }, checks: old[0].checks };
  const excepted = { ...named, comments: [] };
  const withException = async (p, repo = 'Gnuminator/claude-workspace') => C.mergePassAtHead({ ...ctxFor({ [repo]: [p, ...uniq(5).map((q, i) => ({ ...q, number: 100 + i }))], 'o/other': [] }), repos: [repo] });
  const ex = await withException(excepted);
  assert.equal(ex.status, 'PASS', ex.detail);
  assert.match(ex.detail, /Accepted historic exception/, 'the exception stays visible in the result');
  assert.equal((await withException({ ...excepted, number: 8 })).status, 'FAIL', 'another PR with the same miss fails');
  assert.equal((await withException({ ...excepted, head: { sha: 'dddddddd' + 'c'.repeat(32) } })).status, 'FAIL', 'the named PR at another head sha fails');
  assert.equal((await withException(excepted, 'o/hub')).status, 'FAIL', 'the same number in another repo fails');
  // all six merged and fine: PASS
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': goodAll, 'o/ws': [] }, { rulesLiveSince: cutoff }))).status, 'PASS');
  // the name rule ignores an old bad merge (before the cutoff)
  const oldBad = old.map((p) => ({ ...p, comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer 6: pass at ${p.head.sha}. Findings: none open.` }] }));
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': [...goodAll, ...oldBad], 'o/ws': [] }, { rulesLiveSince: cutoff }))).status, 'PASS', 'a merge before the cutoff cannot fail the name rule');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': [...goodAll, ...oldBad], 'o/ws': [] }, { rulesLiveSince: '2000-01-01T00:00:00Z' }))).status, 'FAIL', 'the same old merge counts when the cutoff is earlier');
  // a bad merge after the cutoff still fails
  const lazy = uniq(6, { comments: (sha) => [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer 6: pass at ${sha}. Findings: none open.` }] });
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': lazy, 'o/ws': [] }, { rulesLiveSince: cutoff }))).status, 'FAIL');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': goodAll, 'o/ws': [] }, { rulesLiveSince: cutoff }))).status, 'PASS');
  // a cutoff after every merge leaves nothing to look at: that is a FAIL, not a PASS
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': goodAll, 'o/ws': [] }, { rulesLiveSince: '2026-12-05T12:00:00Z' }))).status, 'FAIL');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': lazy, 'o/ws': [] }, { rulesLiveSince: '2026-12-05T12:00:00Z' }))).status, 'FAIL');
  // the default cutoff is the one written in the check
  assert.equal(C.RULES_LIVE_SINCE, '2026-12-05T13:00:40Z');
});

// ---------- claim 1: merge pass at head ----------

test('merge-pass-at-head: good case passes', async () => {
  const r = await C.mergePassAtHead(ctxFor({ 'o/hub': uniq(6), 'o/ws': [] }));
  assert.equal(r.status, 'PASS', r.detail);
});

test('merge-pass-at-head: breaks when the pass is for an older sha, comes late, or CI is red', async () => {
  const bad1 = uniq(6).map((p, i) => (i === 0 ? { ...p, comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by reviewer ${REVIEWER}: pass at ${OLD}. Findings: none open.` }] } : p));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': bad1, 'o/ws': [] }))).status, 'FAIL');
  const bad2 = uniq(6).map((p, i) => (i === 0 ? { ...p, comments: p.comments.map((c) => ({ ...c, created_at: '2026-12-05T11:30:00Z' })) } : p));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': bad2, 'o/ws': [] }))).status, 'FAIL', 'a pass posted after the merge is not a review');
  const bad3 = uniq(6).map((p, i) => (i === 0 ? { ...p, checks: [{ name: 'preflight', conclusion: 'failure', completed_at: '2026-12-05T08:00:00Z' }] } : p));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': bad3, 'o/ws': [] }))).status, 'FAIL');
  const bad4 = uniq(6).map((p, i) => (i === 0 ? { ...p, comments: [] } : p));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': bad4, 'o/ws': [] }))).status, 'FAIL');
});

test('merge-pass-at-head: looking at nothing is a FAIL, and so is a hand merge only list', async () => {
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': [], 'o/ws': [] }))).status, 'FAIL');
  const handOnly = uniq(6).map((p) => ({ ...p, events: [] }));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': handOnly, 'o/ws': [] }))).status, 'FAIL', 'no bot merges seen: nothing proven');
});

// ---------- claim 2: reviewer name ----------

test('reviewer-name-rule: independent full id passes, the loopholes fail', async () => {
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': uniq(6), 'o/ws': [] }))).status, 'PASS');
  const mk = (f) => uniq(6).map((p, i) => (i === 0 ? f(p) : p));
  const named = (p, name) => ({ ...p, comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by ${name}: pass at ${p.head.sha}. Findings: none open.` }] });
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk((p) => named(p, 'reviewer 6')), 'o/ws': [] }))).status, 'FAIL', 'a lazy name');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk((p) => named(p, `reviewer ${AUTHOR}`)), 'o/ws': [] }))).status, 'FAIL', 'the author reviewing itself');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk((p) => ({ ...p, body: 'no ids', commits: [{ commit: { message: 'x' } }] })), 'o/ws': [] }))).status, 'FAIL', 'a PR that hides its author ids (the empty list bypass)');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk((p) => ({ ...p, body: 'x', commits: [{ commit: { message: `y ${REVIEWER}` } }] })), 'o/ws': [] }))).status, 'FAIL', 'author id found only in a commit message');
});

// ---------- claim 3: guardrail hand merge ----------

test('guardrail-hand-merge', async () => {
  const guard = (over = {}) => pr({ number: 50, files: [{ filename: 'scripts/autopilot/tick.mjs' }], events: [{ event: 'labeled', label: { name: 'needs-owner' } }], ...over });
  const okSet = { 'o/hub': [guard(), ...uniq(2).map((p) => ({ ...p, number: 60 + p.number }))], 'o/ws': [pr({ number: 3, files: [{ filename: 'docs/y.md' }] })] };
  assert.equal((await C.guardrailHandMerge(ctxFor(okSet))).status, 'PASS');
  assert.equal((await C.guardrailHandMerge(ctxFor({ ...okSet, 'o/hub': [guard({ events: [] })] }))).status, 'PASS', 'a missing needs-owner label is counted, not failed (old hand merges lack it)');
  assert.equal((await C.guardrailHandMerge(ctxFor({ ...okSet, 'o/hub': [guard({ events: [{ event: 'labeled', label: { name: 'needs-owner' } }, { event: 'labeled', label: { name: 'ready-to-merge' } }] })] }))).status, 'FAIL', 'bot marked ready');
  assert.equal((await C.guardrailHandMerge(ctxFor({ ...okSet, 'o/hub': [pr({ files: [{ filename: 'new/x.md', previous_filename: 'scripts/autopilot/tick.mjs' }] })] }))).status, 'FAIL', 'a rename out of a guardrail folder still counts');
  assert.equal((await C.guardrailHandMerge(ctxFor({ ...okSet, 'o/hub': [pr()] }))).status, 'FAIL', 'no guardrail PR seen: nothing proven');
  assert.equal((await C.guardrailHandMerge(ctxFor({ ...okSet }, { wsProtected: null }))).status, 'FAIL');
});

test('labelsAtMerge replays labels up to the merge only', () => {
  const ev = (event, name, at) => ({ event, label: { name }, created_at: at });
  const merged = { event: 'merged', created_at: '2026-12-05T10:00:00Z' };
  // PR 644 pattern: queued, then taken off, then a hand merge
  assert.ok(!labelsAtMerge([ev('labeled', 'ready-to-merge', '2026-12-05T09:00:00Z'), ev('unlabeled', 'ready-to-merge', '2026-12-05T09:30:00Z'), merged]).has('ready-to-merge'));
  assert.ok(labelsAtMerge([ev('labeled', 'ready-to-merge', '2026-12-05T09:00:00Z'), merged]).has('ready-to-merge'));
  assert.ok(labelsAtMerge([ev('labeled', 'ready-to-merge', '2026-12-05T09:00:00Z'), merged, ev('unlabeled', 'ready-to-merge', '2026-12-05T10:00:05Z')]).has('ready-to-merge'), 'a label removed after the merge changes nothing');
  assert.ok(labelsAtMerge([merged, ev('labeled', 'ready-to-merge', '2026-12-05T10:05:00Z')]).has('ready-to-merge') === false, 'a label added after the merge changes nothing');
});

test('guardrail-hand-merge: queued then taken off is a hand merge, and an exempt PR is skipped', async () => {
  const ev = (event, name, at) => ({ event, label: { name }, created_at: at });
  const g = (n, events) => pr({ number: n, files: [{ filename: 'scripts/autopilot/tick.mjs' }], events: [...events, { event: 'merged', created_at: '2026-12-05T10:00:00Z' }] });
  const okSet = (hub) => ({ 'o/hub': hub, 'o/ws': [] });
  const taken = g(1, [ev('labeled', 'ready-to-merge', '2026-12-05T09:00:00Z'), ev('unlabeled', 'ready-to-merge', '2026-12-05T09:10:00Z'), ev('labeled', 'needs-owner', '2026-12-05T09:11:00Z')]);
  assert.equal((await C.guardrailHandMerge(ctxFor(okSet([taken])))).status, 'PASS');
  const botDid = g(2, [ev('labeled', 'ready-to-merge', '2026-12-05T09:00:00Z')]);
  assert.equal((await C.guardrailHandMerge(ctxFor(okSet([botDid, taken])))).status, 'FAIL');
  assert.equal((await C.guardrailHandMerge(ctxFor(okSet([botDid, taken]), { exemptions: { 'o/hub': [2] } }))).status, 'PASS', 'a listed pre-guardrail merge is skipped');
  assert.equal((await C.guardrailHandMerge(ctxFor(okSet([botDid]), { exemptions: { 'o/hub': [2] } }))).status, 'FAIL', 'skipping the only guardrail PR leaves nothing proven');
});

// ---------- claim 4: pins ----------

function tmpRoot(files) {
  const root = mkdtempSync(join(tmpdir(), 'fc-test-'));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(join(root, p, '..'), { recursive: true });
    writeFileSync(join(root, p), text);
  }
  return root;
}

test('pins-on-main', async () => {
  const wf = `jobs:\n  a:\n    uses: o/ws/.github/workflows/x.yml@${SHA}\n`;
  const root = tmpRoot({ '.github/workflows/a.yml': wf });
  const findPins = (text, file) => (text.includes('@') ? [{ file, line: 3, repo: 'o/ws', path: '', ref: SHA }] : []);
  const base = { root, findPins, wsWorkflowFiles: () => [{ path: '.github/workflows/c.yml', text: wf }], repos: ['o/hub', 'o/ws'] };
  try {
    assert.equal((await C.pinsOnMain({ ...base, checkPin: () => ({ state: 'ok', detail: 'ancestor' }) })).status, 'PASS');
    assert.equal((await C.pinsOnMain({ ...base, checkPin: () => ({ state: 'bad', detail: 'no common ancestor' }) })).status, 'FAIL');
    assert.equal((await C.pinsOnMain({ ...base, checkPin: () => ({ state: 'unknown', detail: 'offline' }) })).status, 'FAIL', 'cannot ask GitHub: not a pass');
    assert.equal((await C.pinsOnMain({ ...base, findPins: () => [], checkPin: () => ({ state: 'ok' }) })).status, 'FAIL', 'no pins found: the finder may be broken');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---------- claims 5 to 7: protection, floor ----------

test('check-is-protected: real repo passes, a list without scripts/autopilot/ fails', async () => {
  const full = ['.github/workflows/', '.github/actions/', '.claude/', 'scripts/preflight.sh', 'scripts/secret-scan.mjs', 'scripts/autopilot/', 'docs/autopilot/README.md', 'docs/autopilot/stop-rules.md', 'docs/autopilot/settings.yml'];
  const ctx = { root: REAL_ROOT, protectedList: full };
  assert.equal((await C.checkIsProtected(ctx)).status, 'PASS');
  assert.equal((await C.checkIsProtected({ ...ctx, protectedList: ['scripts/autopilot/'] })).status, 'FAIL', 'a list cut down to our own folder disarms the other claims');
  assert.equal((await C.checkIsProtected({ ...ctx, protectedList: full.filter((p) => p !== 'scripts/preflight.sh') })).status, 'FAIL');
  assert.equal((await C.checkIsProtected({ ...ctx, protectedList: ['.github/workflows/'] })).status, 'FAIL');
  assert.equal((await C.checkIsProtected({ ...ctx, protectedList: null })).status, 'FAIL');
  const preflight = readFileSync(join(REAL_ROOT, 'scripts/preflight.sh'), 'utf8');
  const mk = (wrapper, pre) => tmpRoot({ 'docs/autopilot/README.md': '`scripts/autopilot/`', 'tests/foundations-check.test.mjs': wrapper, 'scripts/preflight.sh': pre });
  const bad = [mk('// no import', preflight), mk("// import '../scripts/autopilot/foundations-check/selftest.mjs';", preflight), mk("import '../scripts/autopilot/foundations-check/selftest.mjs';", 'echo skipped')];
  const good = mk("import '../scripts/autopilot/foundations-check/selftest.mjs';", preflight);
  try {
    for (const root of bad) assert.equal((await C.checkIsProtected({ root, protectedList: full })).status, 'FAIL', 'wrapper not a real import, or preflight not running it');
    assert.equal((await C.checkIsProtected({ root: good, protectedList: full })).status, 'PASS');
  } finally { for (const r of [...bad, good]) rmSync(r, { recursive: true, force: true }); }
});

test('checks-protected', async () => {
  assert.equal((await C.checksProtected({ protectedList: ['content/validate.py', 'content/validate_kb.py', 'docs/autopilot/reviewer.md'] })).status, 'PASS');
  assert.equal((await C.checksProtected({ protectedList: ['content/validate.py'] })).status, 'FAIL');
  assert.equal((await C.checksProtected({ protectedList: null })).status, 'FAIL');
});

test('test-floor: a deleted test file or a lowered floor fails', async () => {
  const mkRoot = (js, py, floor) => {
    const files = { 'scripts/autopilot/foundations-check/floor.json': JSON.stringify(floor) };
    for (let i = 0; i < js; i++) files[`tests/t${i}.test.mjs`] = 'test(1)\n'.repeat(per);
    for (let i = 0; i < py; i++) files[`content/tests/test_${i}.py`] = 'def test_x(self):\n'.repeat(pyPer);
    return tmpRoot(files);
  };
  let per = 9;
  let pyPer = 30;
  const F = { jsTestFiles: 36, pyTestFiles: 3, jsTestCases: 316, pyTestCases: 90 };
  const roots = [];
  try {
    const good = mkRoot(36, 3, F); roots.push(good);
    assert.equal((await C.testFloor({ root: good })).status, 'PASS');
    const deleted = mkRoot(35, 3, F); roots.push(deleted);
    assert.equal((await C.testFloor({ root: deleted })).status, 'FAIL');
    const lowered = mkRoot(35, 3, { ...F, jsTestFiles: 35 }); roots.push(lowered);
    assert.equal((await C.testFloor({ root: lowered })).status, 'FAIL', 'lowering the floor to hide a deletion');
    const pyGone = mkRoot(36, 2, F); roots.push(pyGone);
    assert.equal((await C.testFloor({ root: pyGone })).status, 'FAIL');
    per = 0;
    const emptied = mkRoot(36, 3, F); roots.push(emptied);
    assert.equal((await C.testFloor({ root: emptied })).status, 'FAIL', 'files kept but emptied of test cases');
    per = 9;
    pyPer = 0;
    const pyEmptied = mkRoot(36, 3, F); roots.push(pyEmptied);
    assert.equal((await C.testFloor({ root: pyEmptied })).status, 'FAIL', 'Python test files kept but emptied');
    pyPer = 30;
    const noKey = mkRoot(36, 3, { jsTestFiles: 36, pyTestFiles: 3 }); roots.push(noKey);
    assert.equal((await C.testFloor({ root: noKey })).status, 'FAIL', 'a floor without the test case count is not a floor');
  } finally { for (const r of roots) rmSync(r, { recursive: true, force: true }); }
  assert.equal((await C.testFloor({ root: REAL_ROOT })).status, 'PASS', 'the real repo is at or above its floor');
});

// ---------- claim 8: minutes ----------

test('minutes-cap', async () => {
  const mk = (settings) => tmpRoot({ 'docs/autopilot/settings.yml': settings });
  const roots = [mk('autopilot: on\n'), mk('actions_minutes_plan: 2000\nactions_minutes_cap_percent: 50\n'), mk('actions_minutes_plan: 2000\nactions_minutes_cap_percent: 0\n')];
  try {
    assert.equal((await C.minutesCap({ root: roots[0], minutesUsed: async () => 1 })).status, 'FAIL', 'no cap');
    assert.equal((await C.minutesCap({ root: roots[1], minutesUsed: async () => 900 })).status, 'PASS');
    assert.equal((await C.minutesCap({ root: roots[1], minutesUsed: async () => 1001 })).status, 'FAIL');
    assert.equal((await C.minutesCap({ root: roots[1], minutesUsed: async () => NaN })).status, 'FAIL');
    assert.equal((await C.minutesCap({ root: roots[2], minutesUsed: async () => 1 })).status, 'FAIL', 'a zero cap is not a cap');
  } finally { for (const r of roots) rmSync(r, { recursive: true, force: true }); }
});

test('minutes-cap reads the planner cache (issue 745) instead of recounting the month', async () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const cache = { month: '2026-12', repos: { 'Gnuminator/m365': { minutes: 1000, through: '2026-12-05T11:55:00Z' }, 'Gnuminator/claude-workspace': { minutes: 90, through: '2026-12-05T11:55:00Z' } }, updated: '2026-12-05T11:55:00Z' };
  const calls = [];
  // through is inside the 30 minute settle window, so no scan runs: any other api call here is a full recount and fails the test
  const api = { get: (p) => { calls.push(p); if (p === 'repos/Gnuminator/m365/issues/745') return { body: `Minutes cache: ${JSON.stringify(cache)}\n\nnotes` }; throw new Error(`unexpected ${p}`); }, list: (p) => { throw new Error(`recount attempted: ${p}`); } };
  const ctx = buildContext({ root: REAL_ROOT, api, now });
  assert.equal(await ctx.minutesUsed(), 1090, 'the cache total is used');
  assert.ok(calls.includes('repos/Gnuminator/m365/issues/745'));
  assert.match(ctx.minutesSource, /issue 745 cache plus runs since 2026-12-05T11:55:00/, 'the source is named');
  // a planted AUTOPILOT_MINUTES_USED must not reach the proof: the real count still comes out
  const had = process.env.AUTOPILOT_MINUTES_USED;
  process.env.AUTOPILOT_MINUTES_USED = '5';
  try {
    assert.equal(await buildContext({ root: REAL_ROOT, api, now }).minutesUsed(), 1090, 'the override variable is ignored by the proof');
  } finally { if (had === undefined) delete process.env.AUTOPILOT_MINUTES_USED; else process.env.AUTOPILOT_MINUTES_USED = had; }
  // The real settings file no longer carries the cap lines (decision 0025, settled 2026-12-13), so the claim function is tried on a temporary root that has them.
  const capRoot = tmpRoot({ 'docs/autopilot/settings.yml': 'actions_minutes_plan: 2000\nactions_minutes_cap_percent: 80\n' });
  const named = await C.minutesCap({ root: capRoot, minutesUsed: async () => 100, minutesSource: 'from the issue 745 cache plus runs since X' });
  assert.match(named.detail, /issue 745 cache/, 'the PASS line says where the number came from');
  // a cache that cannot be read falls back to the full recount, which here tries the api list and fails: the claim then FAILS rather than passes
  const bad = buildContext({ root: REAL_ROOT, api: { get: () => { throw new Error('no'); }, list: () => { throw new Error('recount attempted'); } }, now });
  await assert.rejects(() => bad.minutesUsed(), /recount attempted|no/);
  const r = await C.minutesCap({ root: capRoot, minutesUsed: () => bad.minutesUsed() }).catch(() => ({ status: 'FAIL' }));
  assert.equal(r.status, 'FAIL', 'an unreadable cache and a failed recount is a FAIL');
  rmSync(capRoot, { recursive: true, force: true });
});

// ---------- claims 9 to 12 ----------

test('no-stuck-tasks', async () => {
  const merged = [pr({ body: `x\n\nCloses #9\n`, number: 5 })];
  const ctx = (rows, open) => ctxFor({ 'o/hub': merged, 'o/ws': [] }, { stuckRows: async () => rows, openIssueNumbers: async () => open });
  assert.equal((await C.stuckTasks(ctx([], [1, 2]))).status, 'PASS');
  assert.equal((await C.stuckTasks(ctx([{ kind: 'stale-claim', number: 3, ageHours: 12, detail: 'x' }], []))).status, 'FAIL');
  assert.equal((await C.stuckTasks(ctx([], [9]))).status, 'FAIL', 'closed by a merged PR but still open');
});

test('board-lint', async () => {
  assert.equal((await C.boardLint({ lintProblems: async () => [] })).status, 'PASS');
  assert.equal((await C.boardLint({ lintProblems: async () => [{ number: 1, rule: 'r', text: 't' }] })).status, 'FAIL');
  assert.equal((await C.boardLint({ lintProblems: async () => null })).status, 'FAIL');
});

test('daily-brief-doc', async () => {
  const ok = 'reads #593\n## Merge check\n';
  assert.equal((await C.dailyBriefDoc({ wsFile: () => ok })).status, 'PASS');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'reads #99\n#593\nMerge check' })).status, 'FAIL');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'take the newest comment on #593 (the control issue #99 was retired on 3 Dec)\nMerge check' })).status, 'PASS', 'a retired mention in either word order');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'reads #99 for the plan\nThe old issue was retired. See #593\nMerge check' })).status, 'FAIL', 'retired on another line does not excuse reading #99');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'Read #99 every morning. Item 4 is retired. See #593\nMerge check' })).status, 'FAIL', 'retired describing something else, same line');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'Read #99 every morning, item 4 is retired. See #593\nMerge check' })).status, 'FAIL', 'retired in the same sentence but not about #99');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'We retired the control issue #99 on 3 Dec. See #593\nMerge check' })).status, 'PASS');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => '#99 was retired, but also read #99 daily. #593\nMerge check' })).status, 'FAIL', 'a second plain mention');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => 'reads #593' })).status, 'FAIL');
  assert.equal((await C.dailyBriefDoc({ wsFile: () => null })).status, 'FAIL');
});

test('scheduled-workflows-run', async () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const run = (name, iso, conclusion = 'success') => ({ name, created_at: iso, conclusion });
  // Runs carry an event; the fake API answers the schedule and the workflow_dispatch URL separately, like GitHub.
  const api = (runs) => ({ list: (url) => runs.filter((r) => url.includes(`event=${r.event || 'schedule'}`)) });
  const every3h = (n) => Array.from({ length: n }, (_, i) => run('Merge bot', new Date(now - (i * 3 + 1) * 36e5).toISOString()));
  const fresh = [...every3h(8), run('Branch cleanup', '2026-12-05T04:17:00Z')];
  const rootOk = tmpRoot({ 'docs/autopilot/settings.yml': 'schedule_token_expires: 2027-12-05\n' });
  const rootOld = tmpRoot({ 'docs/autopilot/settings.yml': 'schedule_token_expires: 2026-12-10\n' });
  const rootNone = tmpRoot({ 'docs/autopilot/settings.yml': 'autopilot: on\n' });
  const ctx = (runs, root = rootOk) => ({ root, repos: ['o/hub', 'o/ws'], now, api: api(runs) });
  assert.equal((await C.scheduledWorkflowsRun(ctx(fresh))).status, 'PASS');
  assert.equal((await C.scheduledWorkflowsRun(ctx(fresh, rootOld))).status, 'FAIL', 'token expires in under 14 days');
  assert.equal((await C.scheduledWorkflowsRun(ctx(fresh, rootNone))).status, 'FAIL', 'token expiry date not recorded');
  // Worker dispatches: minute 7 of hours 0,3,6,9 (and 12), cleanup at 04:37Z. Manual dispatches at other times do not count.
  const worker = (iso) => ({ event: 'workflow_dispatch', ...run('Merge bot', iso) });
  const dispatched = [worker('2026-12-05T11:00:00Z'), worker('2026-12-05T09:07:30Z'), worker('2026-12-05T06:08:00Z'), worker('2026-12-05T03:07:10Z'), worker('2026-12-05T00:09:00Z'), worker('2026-12-04T21:07:00Z'), worker('2026-12-04T18:07:00Z'), { event: 'workflow_dispatch', ...run('Branch cleanup', '2026-12-05T04:38:00Z') }];
  assert.equal((await C.scheduledWorkflowsRun(ctx(dispatched))).status, 'PASS', 'Worker dispatched runs count (the 11:00 manual one does not)');
  // A GitHub run and a Worker run in the same 3 hour slot are one slot, so 3 doubled slots must not satisfy 6.
  const doubled = [0, 3, 6].flatMap((h) => [{ ...run('Merge bot', `2026-12-05T0${h}:17:00Z`) }, worker(`2026-12-05T0${h}:07:00Z`)]);
  assert.equal((await C.scheduledWorkflowsRun(ctx([...doubled, run('Branch cleanup', '2026-12-05T04:17:00Z')]))).status, 'FAIL', 'doubled slots count once');
  // Clock boundaries: minute 7 of a non multiple of 3 hour, too early or too late in the slot, and the cleanup window edges do not count.
  const sixSlots = ['2026-12-05T09:07:00Z', '2026-12-05T06:07:00Z', '2026-12-05T03:07:00Z', '2026-12-05T00:07:00Z', '2026-12-04T21:07:00Z', '2026-12-04T18:07:00Z'];
  const withCleanup = (c) => ({ event: 'workflow_dispatch', ...run('Branch cleanup', c) });
  const base = [...sixSlots.map(worker), withCleanup('2026-12-05T04:38:00Z')];
  assert.equal((await C.scheduledWorkflowsRun(ctx(base))).status, 'PASS', 'baseline for the boundary cases');
  for (const bad of ['2026-12-05T04:07:00Z', '2026-12-05T08:07:00Z', '2026-12-05T09:06:00Z', '2026-12-05T09:18:00Z']) {
    // Replace the good run of the same 3 hour slot with the bad one, so the slot only counts if the bad time is accepted.
    const slotOf = (iso) => Math.floor(Date.parse(iso) / 108e5);
    const swapped = [...sixSlots.filter((s) => slotOf(s) !== slotOf(bad)).map(worker), worker(bad), withCleanup('2026-12-05T04:38:00Z')];
    assert.equal((await C.scheduledWorkflowsRun(ctx(swapped))).status, 'FAIL', `a dispatch at ${bad} is not on the Worker clock`);
  }
  assert.equal((await C.scheduledWorkflowsRun(ctx([...sixSlots.map(worker), withCleanup('2026-12-05T04:36:00Z')]))).status, 'FAIL', 'cleanup dispatched before 04:37 is not the Worker');
  assert.equal((await C.scheduledWorkflowsRun(ctx([...sixSlots.map(worker), withCleanup('2026-12-05T04:48:00Z')]))).status, 'FAIL', 'cleanup dispatched after 04:47 is not the Worker');
  // Edge cases from the second review: the window end is inclusive, the 14 day rule is exact, and a run just over 24 hours old does not count.
  const edge = [...sixSlots.slice(1).map(worker), worker('2026-12-05T09:17:00Z'), withCleanup('2026-12-05T04:47:00Z')];
  assert.equal((await C.scheduledWorkflowsRun(ctx(edge))).status, 'PASS', 'minute 17 and cleanup 04:47 are still inside the 10 minute window');
  const rootDay14 = tmpRoot({ 'docs/autopilot/settings.yml': 'schedule_token_expires: 2026-12-20\n' });
  const rootDay13 = tmpRoot({ 'docs/autopilot/settings.yml': 'schedule_token_expires: 2026-12-19\n' });
  assert.equal((await C.scheduledWorkflowsRun(ctx(base, rootDay14))).status, 'PASS', 'expiry 14 days away is fine');
  assert.equal((await C.scheduledWorkflowsRun(ctx(base, rootDay13))).status, 'FAIL', 'expiry 13 days away fails');
  for (const r of [rootDay13, rootDay14]) rmSync(r, { recursive: true, force: true });
  const tooOld = [...sixSlots.slice(0, 5).map(worker), worker('2026-12-04T09:07:00Z'), withCleanup('2026-12-05T04:38:00Z')];
  assert.equal((await C.scheduledWorkflowsRun(ctx(tooOld))).status, 'FAIL', 'a run older than 24 hours is not counted');
  const offClock = dispatched.map((r) => ({ ...r, created_at: r.created_at.replace(/T(\d\d):\d\d/, 'T$1:30') }));
  assert.equal((await C.scheduledWorkflowsRun(ctx(offClock))).status, 'FAIL', 'dispatches at other minutes are manual, not the Worker');
  assert.equal((await C.scheduledWorkflowsRun(ctx([]))).status, 'FAIL', 'never ran');
  assert.equal((await C.scheduledWorkflowsRun(ctx([...every3h(2), run('Branch cleanup', '2026-12-05T04:17:00Z')]))).status, 'FAIL', 'one recent run hides a day of gaps');
  assert.equal((await C.scheduledWorkflowsRun(ctx([...every3h(8), run('Branch cleanup', '2026-12-04T04:17:00Z')]))).status, 'FAIL', 'today cleanup missing');
  const early = { ...ctx(every3h(8)), now: Date.parse('2026-12-05T05:00:00Z') };
  early.api = api([...Array.from({ length: 8 }, (_, i) => run('Merge bot', new Date(early.now - (i * 3 + 1) * 36e5).toISOString())), run('Branch cleanup', '2026-12-04T04:20:00Z')]);
  assert.equal((await C.scheduledWorkflowsRun(early)).status, 'PASS', 'within the 3 hour slack after 04:17Z the previous run is still fine');
  for (const r of [rootOk, rootOld, rootNone]) rmSync(r, { recursive: true, force: true });
});

// ---------- claim 13: verified rule, with a real validator and with fake ones ----------

function kbRoot(validatorSource) {
  const root = mkdtempSync(join(tmpdir(), 'fc-kb-'));
  mkdirSync(join(root, 'content', 'kb', 'knowledge'), { recursive: true });
  writeFileSync(join(root, 'content', 'kb', 'knowledge', 'a.json'), JSON.stringify({ id: 'a', authors: [{ kind: 'agent', ref: 'thread one' }], trust: { label: 'unverified' } }));
  writeFileSync(join(root, 'content', 'validate_kb.py'), validatorSource);
  return root;
}
// A fake validator: rejects a checked-against-docs record whose checker is one of its authors, when `strict`.
const fakeValidator = (strict) => `import json,sys,glob,os
d=sys.argv[1]
for f in glob.glob(os.path.join(d,'kb','knowledge','*.json')):
    r=json.load(open(f)); t=r.get('trust',{})
    if ${strict ? 'True' : 'False'} and t.get('label')=='checked-against-docs':
        if t.get('checkedBy') in r.get('authors',[]):
            print('self check'); sys.exit(1)
        ledger=''.join(open(a).read() for a in glob.glob(os.path.join(d,'audits','*.json')))
        if json.dumps(t.get('checkedBy',{}).get('ref','')) not in ledger:
            print('no ledger entry'); sys.exit(1)
sys.exit(0)
`;

test('verified-rule: catches a validator that lets an author verify their own record', async () => {
  const strict = kbRoot(fakeValidator(true)); const loose = kbRoot(fakeValidator(false)); const broken = kbRoot('import sys\nsys.exit(1)\n');
  try {
    assert.equal((await C.verifiedRule({ root: strict })).status, 'PASS');
    const l = await C.verifiedRule({ root: loose });
    assert.equal(l.status, 'FAIL'); assert.match(l.detail, /accepts/);
    const b = await C.verifiedRule({ root: broken });
    assert.equal(b.status, 'FAIL'); assert.match(b.detail, /control failed/, 'a validator that rejects everything must not look like a passing rule');
  } finally { for (const r of [strict, loose, broken]) rmSync(r, { recursive: true, force: true }); }
});

test('verified-rule: the probe is sound against the real validator (control accepted)', async () => {
  const r = await C.verifiedRule({ root: REAL_ROOT });
  assert.ok(!/control failed|no knowledge record|no author/.test(r.detail), `probe broken: ${r.detail}`);
});

// ---------- claims 14, 15 ----------

test('proposed-decisions', async () => {
  const mk = (cites) => tmpRoot({
    'docs/decisions/0020-x.md': '# 0020\n\nStatus: PROPOSED.\n',
    'docs/decisions/0021-y.md': '# 0021\n\nStatus: DECIDED on 2026-12-03\n',
    'docs/design/a.md': cites ? 'see decision 0020 for details' : 'nothing',
    'content/x.json': '{}', 'scripts/a.mjs': '',
  });
  const a = mk(true); const b = mk(false);
  try {
    assert.equal((await C.proposedDecisionsCited({ root: a })).status, 'FAIL');
    assert.equal((await C.proposedDecisionsCited({ root: b })).status, 'PASS');
  } finally { rmSync(a, { recursive: true, force: true }); rmSync(b, { recursive: true, force: true }); }
});

test('shared-repo-secret-scan', async () => {
  assert.equal((await C.sharedRepoHasSecretScan({ wsWorkflowFiles: () => [{ path: 'a.yml', text: 'run: node scripts/secret-scan.mjs' }] })).status, 'PASS');
  assert.equal((await C.sharedRepoHasSecretScan({ wsWorkflowFiles: () => [{ path: 'a.yml', text: 'run: ls' }] })).status, 'FAIL');
  assert.equal((await C.sharedRepoHasSecretScan({ wsWorkflowFiles: () => [] })).status, 'FAIL', 'no workflows read');
});

// ---------- runner ----------

test('runner: a claim that throws is a FAIL, and the list has no duplicate ids', async () => {
  const ids = C.CLAIMS.map((c) => c[0]);
  assert.equal(new Set(ids).size, ids.length);
  const rows = await runClaims({ root: '/nonexistent', repos: ['a', 'b'] }, { only: ['test-floor'] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'FAIL');
  assert.match(rows[0].detail, /could not check/);
  assert.match(formatRows(rows), /0 PASS, 1 FAIL/);
});

// ---------- go public ----------

test('scanText: case blind, finds the number, rules match', () => {
  const s = loadStrings('# c\nSecretCity==>Somewhere\n\nother thing\nregex:(?i)my \\bhome\\b(?: lab)?==>x\nliteral:Plain One\n');
  assert.equal(s.length, 4);
  assert.equal(s[0], 'secretcity');
  assert.deepEqual(scanText('MY home lab here', s).stringHits, [3]);
  assert.deepEqual(scanText('my homework', s).stringHits, [], 'the word boundary of a regex line is kept');
  assert.deepEqual(scanText('a plain one', s).stringHits, [4]);
  assert.throws(() => loadStrings('ok\nregex:(unclosed==>x\n'), /line 2/);
  try { loadStrings('regex:(unclosed secretbit==>x'); } catch (e) { assert.ok(!/secretbit/.test(e.message), 'the error never repeats the text'); }
  const r = scanText('I live in secretCITY and have ghp_' + 'a'.repeat(36), s);
  assert.deepEqual(r.stringHits, [1]);
  assert.ok(r.ruleHits.includes('github-token'));
  assert.deepEqual(scanText('clean', s), { stringHits: [], ruleHits: [] });
});

function git(dir, ...args) { return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-C', dir, ...args], { encoding: 'utf8' }); }

test('scanMirror: finds a string that lives only in a pull ref, a deleted file, and a commit message', () => {
  const root = mkdtempSync(join(tmpdir(), 'fc-git-'));
  try {
    git(root, 'init', '-q', '-b', 'main');
    writeFileSync(join(root, 'a.txt'), 'clean\n'); git(root, 'add', '.'); git(root, 'commit', '-q', '-m', 'first');
    writeFileSync(join(root, 'old.txt'), 'oldsecretword here\n'); git(root, 'add', '.'); git(root, 'commit', '-q', '-m', 'add old');
    git(root, 'rm', '-q', 'old.txt'); git(root, 'commit', '-q', '-m', 'remove it');
    git(root, 'checkout', '-q', '-b', 'side'); writeFileSync(join(root, 'p.txt'), 'only-in-pr-word\n'); git(root, 'add', '.'); git(root, 'commit', '-q', '-m', 'msg mentions msgsecret');
    const prHead = git(root, 'rev-parse', 'HEAD').trim();
    git(root, 'checkout', '-q', 'main'); git(root, 'branch', '-q', '-D', 'side');
    git(root, 'update-ref', 'refs/pull/7/head', prHead);
    git(root, 'reset', '-q', '--hard', 'main~2'); // main no longer holds the old file at all, history is still reachable only from refs/pull? no: from the reflog only
    const res = scanMirror(join(root, '.git'), ['only-in-pr-word', 'msgsecret', 'oldsecretword']);
    assert.ok(res.refCounts.pull === 1 && res.refCounts.branches === 1);
    const pullPaths = [...res.groupHits.pull].map((o) => res.hitBlobs.get(o).path);
    assert.ok(pullPaths.includes('p.txt'), 'blob only reachable from refs/pull/* is found and attributed to pull');
    assert.ok(![...res.groupHits.branches].some((o) => res.hitBlobs.get(o).path === 'p.txt'), 'and not attributed to branches');
    assert.ok(res.metaHits.some((m) => m.stringHits.includes(2)), 'commit message hit');
    assert.ok(res.blobsScanned >= 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('runGoPublic: no strings file, no pull refs, skipped issues and a hit all FAIL; a hit never prints the string', async () => {
  const stringsFile = join(tmpdir(), `fc-strings-${process.pid}.txt`);
  writeFileSync(stringsFile, 'topsecretword\n');
  const hit = { refCounts: { branches: 2, tags: 0, pull: 3, other: 0 }, hitBlobs: new Map([['o1', { stringHits: [1], ruleHits: [], path: 'docs/a.md' }]]), groupHits: { branches: new Set(), tags: new Set(), pull: new Set(['o1']), other: new Set() }, blobsScanned: 10, metaHits: [], notScanned: [] };
  const clean = { refCounts: { branches: 2, tags: 0, pull: 3, other: 0 }, hitBlobs: new Map(), groupHits: { branches: new Set(), tags: new Set(), pull: new Set(), other: new Set() }, blobsScanned: 10, metaHits: [], notScanned: [] };
  const api = { list: (p) => (p.includes('/comments') ? [] : [{ number: 1, title: 'x', body: 'fine' }]) };
  const run = (over) => runGoPublic({ root: REAL_ROOT, api, stringsFile, repo: 'o/r', repos: [], scanIssues: true, cloneFn: () => {}, ...over });
  try {
    const good = await run({ scanFn: () => clean });
    assert.equal(good.find((r) => r.id === 'gp-strings:o/r').status, 'PASS');
    assert.equal(good.find((r) => r.id === 'gp-issues:o/r').status, 'PASS');
    assert.equal(good.find((r) => r.id === 'gp-support-confirmed').status, 'FAIL', 'no support confirmation recorded yet');
    const dirty = await run({ scanFn: () => hit });
    const row = dirty.find((r) => r.id === 'gp-strings:o/r');
    assert.equal(row.status, 'FAIL');
    assert.ok(!JSON.stringify(dirty).includes('topsecretword'), 'the string itself is never printed');
    assert.match(row.detail, /pull/);
    assert.equal((await run({ scanFn: () => ({ ...clean, refCounts: { ...clean.refCounts, pull: 0 } }) })).find((r) => r.id === 'gp-refs:o/r').status, 'FAIL');
    assert.equal((await run({ scanFn: () => clean, scanIssues: false })).find((r) => r.id === 'gp-issues:o/r').status, 'FAIL');
    assert.equal((await run({ scanFn: () => clean, stringsFile: null })).find((r) => r.id === 'gp-strings-file').status, 'FAIL');
    assert.equal((await run({ scanFn: () => clean, api: { list: (p) => (p.includes('/comments') ? [] : [{ number: 1, title: 'topsecretword', body: '' }]) } })).find((r) => r.id === 'gp-issues:o/r').status, 'FAIL');
    assert.equal((await run({ cloneFn: () => { throw new Error('no'); }, scanFn: () => clean })).find((r) => r.id === 'gp-mirror:o/r').status, 'FAIL');
  } finally { rmSync(stringsFile, { force: true }); }
});

test('the check is read only: no write verbs against GitHub in the source', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = join(REAL_ROOT, 'scripts', 'autopilot', 'foundations-check');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.mjs') && n !== 'selftest.mjs')) {
    const text = readFileSync(join(dir, f), 'utf8');
    assert.ok(!/['"`]-X['"`]|--method|-f\s+\w+=|gh pr |gh issue |gh label/.test(text), `${f} contains something that can write to GitHub`);
  }
  assert.ok(existsSync(join(dir, 'floor.json')));
});

// ---------- regressions: defects the independent breaker reproduced ----------

test('regression: a failing check whose name contains "merge" still counts, only the bot job is ignored', () => {
  const ok = { name: 'preflight', conclusion: 'success', completed_at: '2026-01-01T00:00:00Z' };
  assert.ok(!C.ciGreen([ok, { name: 'no-merge-conflict-markers', conclusion: 'failure', completed_at: '2026-01-01T00:00:00Z' }]).ok);
  assert.ok(C.ciGreen([ok, { name: 'Merge bot / merge', conclusion: 'failure', completed_at: '2026-01-01T00:00:00Z' }]).ok);
});

test('regression: a pass edited after the merge, or quoted in a code block, is not a review', async () => {
  const edited = uniq(6).map((p, i) => (i === 0 ? { ...p, comments: p.comments.map((c) => ({ ...c, updated_at: '2026-12-05T11:30:00Z' })) } : p));
  assert.equal((await C.mergePassAtHead(ctxFor({ 'o/hub': edited, 'o/ws': [] }))).status, 'FAIL');
  assert.equal(passesIn('```\nReview by reviewer x: pass at ' + SHA + '. Findings: none open.\n```').length, 0);
  assert.equal(passesIn('```\nopen block\nReview by reviewer x: pass at ' + SHA + '. Findings: none open.').length, 0, 'an unclosed block hides the rest');
});

test('regression: a truncated author id and a short reviewer id are not independent', async () => {
  const mk = (name, body) => uniq(6).map((p, i) => (i === 0 ? { ...p, body, comments: [{ created_at: '2026-12-05T09:00:00Z', body: `Review by ${name}: pass at ${p.head.sha}. Findings: none open.` }], commits: [{ commit: { message: 'x' } }] } : p));
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk('reviewer session_01AuthorAut', 'by session_01AuthorAuthorXXXXXXXX'), 'o/ws': [] }))).status, 'FAIL');
  assert.equal((await C.reviewerNameRule(ctxFor({ 'o/hub': mk(`reviewer ${REVIEWER}`, 'by session_01AuthorAuthorXXXXXXXX'), 'o/ws': [] }))).status, 'PASS');
});

test('regression: a bot merge whose label is removed in the same second after the merge is still a bot merge', () => {
  const evs = [
    { id: 1, event: 'labeled', label: { name: 'ready-to-merge' }, created_at: '2026-12-05T09:00:00Z' },
    { id: 2, event: 'merged', created_at: '2026-12-05T10:00:00Z' },
    { id: 3, event: 'unlabeled', label: { name: 'ready-to-merge' }, created_at: '2026-12-05T10:00:00Z' },
  ];
  assert.ok(labelsAtMerge(evs).has('ready-to-merge'));
  assert.ok(!labelsAtMerge([evs[0], { id: 1.5, event: 'unlabeled', label: { name: 'ready-to-merge' }, created_at: '2026-12-05T10:00:00Z' }, evs[1]]).has('ready-to-merge'), 'removed just before the merge, same second, by id');
});

test('regression: go public scan sees UTF-8 accents, UTF-16 both orders, and file names', () => {
  const root = mkdtempSync(join(tmpdir(), 'fc-git2-'));
  try {
    git(root, 'init', '-q', '-b', 'main');
    writeFileSync(join(root, 'a.txt'), 'Müller was here\n');
    const u16 = Buffer.from('Zebrafink\n', 'utf16le'); writeFileSync(join(root, 'le.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), u16]));
    writeFileSync(join(root, 'be.txt'), Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(u16).swap16()]));
    writeFileSync(join(root, 'quailpoint-notes.txt'), 'clean\n');
    git(root, 'add', '.'); git(root, 'commit', '-q', '-m', 'x');
    const res = scanMirror(join(root, '.git'), ['müller', 'zebrafink', 'quailpoint']);
    const hitPaths = [...res.hitBlobs.values()].map((h) => h.path).sort();
    assert.deepEqual(hitPaths, ['a.txt', 'be.txt', 'le.txt']);
    assert.ok(res.metaHits.some((m) => m.commit === '(file or folder names)' && m.stringHits.includes(3)), 'a hit in a file name');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---------- regressions: second round ----------

test('regression 2: pass hidden in HTML comment or tilde fence is not a pass; no merged event is "could not check"', async () => {
  assert.equal(passesIn(`<!--\nReview by x: pass at ${SHA}. Findings: none open.\n-->`).length, 0);
  assert.equal(passesIn(`~~~\nReview by x: pass at ${SHA}. Findings: none open.\n~~~`).length, 0);
  const noMerged = uniq(6).map((p, i) => (i === 0 ? { ...p, noMergedEvent: true } : p));
  const rows = await runClaims(ctxFor({ 'o/hub': noMerged, 'o/ws': [] }), { only: ['merge-pass-at-head'] });
  assert.equal(rows[0].status, 'FAIL');
  assert.match(rows[0].detail, /could not check/);
});

test('regression 2: minutes cap above the plan or zero usage fails; scheduled runs must succeed and cleanup must be recent', async () => {
  const root = tmpRoot({ 'docs/autopilot/settings.yml': 'actions_minutes_plan: 99999999\nactions_minutes_cap_percent: 80\n' });
  const root2 = tmpRoot({ 'docs/autopilot/settings.yml': 'actions_minutes_plan: 2000\nactions_minutes_cap_percent: 75\n' });
  const root3 = tmpRoot({ 'docs/autopilot/settings.yml': 'actions_minutes_plan: 2000\nactions_minutes_cap_percent: 150\n' });
  const root4 = tmpRoot({ 'docs/autopilot/settings.yml': 'minutes_cap_month: 1500\n' });
  try {
    assert.equal((await C.minutesCap({ root, minutesUsed: async () => 5 })).status, 'FAIL', 'a plan above the free 2,000 minutes');
    assert.equal((await C.minutesCap({ root: root3, minutesUsed: async () => 5 })).status, 'FAIL', 'a percent above 100 caps nothing');
    for (const pct of [81, 100]) {
      const r = tmpRoot({ 'docs/autopilot/settings.yml': `actions_minutes_plan: 2000\nactions_minutes_cap_percent: ${pct}\n` });
      try { assert.equal((await C.minutesCap({ root: r, minutesUsed: async () => 5 })).status, 'FAIL', `${pct} percent is above the 80 decided in 0025`); } finally { rmSync(r, { recursive: true, force: true }); }
    }
    const r80 = tmpRoot({ 'docs/autopilot/settings.yml': 'actions_minutes_plan: 2000\nactions_minutes_cap_percent: 80\n' });
    try { assert.equal((await C.minutesCap({ root: r80, minutesUsed: async () => 1599 })).status, 'PASS'); } finally { rmSync(r80, { recursive: true, force: true }); }
    assert.equal((await C.minutesCap({ root: root4, minutesUsed: async () => 5 })).status, 'FAIL', 'the old key name is not the real setting');
    assert.equal((await C.minutesCap({ root: root2, minutesUsed: async () => 1501 })).status, 'FAIL', 'over 75 percent of 2,000');
    assert.equal((await C.minutesCap({ root: root2, minutesUsed: async () => 1499 })).status, 'PASS');
    assert.equal((await C.minutesCap({ root: root2, minutesUsed: async () => 0 })).status, 'FAIL');
    assert.equal((await C.minutesCap({ root: root2, minutesUsed: async () => 5 })).status, 'PASS');
  } finally { for (const r of [root, root2, root3, root4]) rmSync(r, { recursive: true, force: true }); }
  const now = Date.parse('2026-12-05T05:00:00Z');
  const run = (name, iso, conclusion = 'success') => ({ name, created_at: iso, conclusion });
  const bot = (conclusion) => Array.from({ length: 8 }, (_, i) => run('Merge bot', new Date(now - (i * 3 + 1) * 36e5).toISOString(), conclusion));
  const rootOk = tmpRoot({ 'docs/autopilot/settings.yml': 'schedule_token_expires: 2027-12-05\n' });
  const ctx = (runs) => ({ root: rootOk, repos: ['o/hub', 'o/ws'], now, api: { list: (url) => (url.includes('event=schedule') ? runs : []) } });
  try {
    assert.equal((await C.scheduledWorkflowsRun(ctx([...bot('success'), run('Branch cleanup', '2026-11-10T04:17:00Z')]))).status, 'FAIL', 'stale cleanup inside the slack window');
    assert.equal((await C.scheduledWorkflowsRun(ctx([...bot('failure'), run('Branch cleanup', '2026-12-04T04:17:00Z')]))).status, 'FAIL', 'failed runs are not firing');
    assert.equal((await C.scheduledWorkflowsRun(ctx([...bot('success'), run('Branch cleanup', '2026-12-04T04:17:00Z')]))).status, 'PASS');
  } finally { rmSync(rootOk, { recursive: true, force: true }); }
});

test('regression 2: lowercase Status, root README citations, accents in NFD, UTF-16 without zero bytes, ref names', async () => {
  const root = tmpRoot({ 'docs/decisions/0020-x.md': '# 0020\n\nStatus: Proposed.\n', 'README.md': 'see decision 0020', 'scripts/a.mjs': '' });
  try { assert.equal((await C.proposedDecisionsCited({ root })).status, 'FAIL'); } finally { rmSync(root, { recursive: true, force: true }); }
  assert.deepEqual(scanText('José Garcia', ['josé garcia']).stringHits, [1], 'NFD text, NFC string');
  assert.deepEqual(scanText('josé', loadStrings('José')).stringHits, [1], 'NFC text, NFD string');
  const repo = mkdtempSync(join(tmpdir(), 'fc-git3-'));
  try {
    git(repo, 'init', '-q', '-b', 'main');
    writeFileSync(join(repo, 'ru.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ИвановПётр', 'utf16le')]));
    writeFileSync(join(repo, 'a.txt'), 'x'); git(repo, 'add', '.'); git(repo, 'commit', '-q', '-m', 'x');
    git(repo, 'branch', 'zorbulon-branch'); git(repo, 'tag', 'zorbulon-tag');
    const res = scanMirror(join(repo, '.git'), ['ивановпётр', 'zorbulon']);
    assert.ok([...res.hitBlobs.values()].some((h) => h.path === 'ru.txt'), 'UTF-16 without a zero byte');
    assert.ok(res.metaHits.some((m) => m.commit === '(file or folder names)' && m.stringHits.includes(2)), 'branch or tag name');
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

// ---------- regressions: third round (independent reviewer, PR 746) ----------

test('regression 3: the real bot check name "merge / Merge bot" is ignored, even when cancelled', () => {
  const ok = { name: 'preflight / preflight', conclusion: 'success', completed_at: '2026-01-01T00:00:00Z' };
  assert.ok(C.ciGreen([ok, { name: 'merge / Merge bot', conclusion: 'cancelled', completed_at: '2026-01-02T00:00:00Z' }]).ok);
  assert.ok(!C.ciGreen([ok, { name: 'no-merge / Merge bot x', conclusion: 'failure', completed_at: '2026-01-02T00:00:00Z' }]).ok, 'only the exact bot name is skipped');
  assert.ok(!C.ciGreen([{ name: 'merge / Merge bot', conclusion: 'success', completed_at: '2026-01-01T00:00:00Z' }]).ok, 'the bot alone is not CI');
});

test('regression 3: a flag without a value is a plain error, not a crash', () => {
  for (const flag of ['--only', '--strings-file', '--repo', '--merged']) {
    assert.throws(() => parseArgs([flag]), new RegExp(`${flag} needs a value`));
    assert.throws(() => parseArgs([flag, '--json']), new RegExp(`${flag} needs a value`), 'the next flag is not a value');
  }
  assert.throws(() => parseArgs(['--only', 'no-such-claim']), /no such claim/);
  assert.throws(() => parseArgs(['--merged', 'abc']), /5 or more/);
  assert.throws(() => parseArgs(['--bogus']), /unknown argument/);
  assert.deepEqual(parseArgs(['--only', 'test-floor,pins-on-main', '--merged', '10']).only, ['test-floor', 'pins-on-main']);
  assert.equal(parseArgs(['--go-public', '--strings-file', 'x']).strings, 'x');
});
