import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportIssues } from '../scripts/backup/issues.mjs';

// A fake gh, in the same spirit as tests/autopilot-tick.test.mjs: no network, no real repo.
const SCRIPT = new URL('../scripts/backup/issues.mjs', import.meta.url).pathname;

function data({ issues = 250, prs = 7, commentsOn = { 3: 2, 160: 101 }, labels = 3 } = {}) {
  const list = [];
  let n = 1;
  for (let i = 0; i < issues + prs; i++, n++) {
    const isPr = i % 36 === 5 && list.filter((x) => x.pull_request).length < prs;
    list.push({ number: n, title: `t${n}`, body: '', comments: commentsOn[n] || 0, ...(isPr ? { pull_request: {} } : {}) });
  }
  // Newest first, like the real API.
  list.reverse();
  const real = list.filter((x) => !x.pull_request).length;
  const comments = {};
  for (const [k, v] of Object.entries(commentsOn)) comments[k] = Array.from({ length: v }, (_, j) => ({ id: Number(k) * 1000 + j, body: `c${j}` }));
  const labs = Array.from({ length: labels }, (_, i) => ({ name: `label-${labels - i}` }));
  return { list, comments, labs, real };
}

// An in-process fake for exportIssues. It checks that paging is by number and asks for state=all.
function fakeGh(d, log = []) {
  return (path) => {
    log.push(path);
    const p = path.replace(/^repos\/[^/]+\/[^/]+\//, '');
    let m;
    if ((m = p.match(/^issues\?state=all&per_page=100&page=(\d+)$/))) return d.list.slice((m[1] - 1) * 100, m[1] * 100);
    if ((m = p.match(/^issues\/(\d+)\/comments\?per_page=100&page=(\d+)$/))) return (d.comments[m[1]] || []).slice((m[2] - 1) * 100, m[2] * 100);
    if ((m = p.match(/^labels\?per_page=100&page=(\d+)$/))) return d.labs.slice((m[1] - 1) * 100, m[1] * 100);
    throw new Error(`unexpected call ${path}`);
  };
}

test('exported issue count equals the API count, pull requests are skipped, pages past 100 are read', () => {
  const d = data();
  const dir = mkdtempSync(join(tmpdir(), 'bk-issues-'));
  try {
    const c = exportIssues({ repo: 'o/r', target: dir, gh: fakeGh(d), now: () => '2026-12-03T00:00:00Z' });
    assert.equal(c.issues, d.real);
    assert.equal(c.pullRequestsSkipped, d.list.length - d.real);
    assert.equal(readdirSync(join(dir, 'issues')).length, d.real);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'COUNT.json'), 'utf8')), c);
    assert.equal(c.exportedAt, '2026-12-03T00:00:00Z');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('comments are paged and stored with their issue, labels are sorted', () => {
  const d = data();
  const dir = mkdtempSync(join(tmpdir(), 'bk-issues-'));
  try {
    const c = exportIssues({ repo: 'o/r', target: dir, gh: fakeGh(d) });
    assert.equal(c.comments, 103);
    const big = JSON.parse(readFileSync(join(dir, 'issues', '160.json'), 'utf8'));
    assert.equal(big.comments.length, 101);
    assert.equal(big.issue.number, 160);
    const labels = JSON.parse(readFileSync(join(dir, 'labels.json'), 'utf8'));
    assert.deepEqual(labels.map((l) => l.name), ['label-1', 'label-2', 'label-3']);
    assert.equal(c.labels, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('exactly 100 items still reads the next, empty page instead of stopping', () => {
  const d = data({ issues: 100, prs: 0, commentsOn: {} });
  const dir = mkdtempSync(join(tmpdir(), 'bk-issues-'));
  const log = [];
  try {
    const c = exportIssues({ repo: 'o/r', target: dir, gh: fakeGh(d, log) });
    assert.equal(c.issues, 100);
    assert.ok(log.some((p) => p.includes('state=all&per_page=100&page=2')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a failing API call fails the export instead of writing a partial count', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bk-issues-'));
  try {
    assert.throws(() => exportIssues({ repo: 'o/r', target: dir, gh: () => { throw new Error('boom'); } }), /boom/);
    assert.throws(() => exportIssues({ repo: 'bad repo', target: dir, gh: () => [] }), /owner\/name/);
    assert.throws(() => exportIssues({ repo: 'o/r', target: dir, gh: () => ({ message: 'rate limited' }) }), /expected a list/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the command line works with a fake gh on PATH and never prints a token', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bk-cli-'));
  const out = join(dir, 'out');
  try {
    const gh = join(dir, 'gh');
    writeFileSync(gh, `#!/usr/bin/env node
const p = process.argv[3];
if (/issues\\?state=all/.test(p)) console.log(JSON.stringify(/page=1$/.test(p) ? [{ number: 1, title: 'a', comments: 0 }, { number: 2, title: 'pr', comments: 0, pull_request: {} }] : []));
else console.log('[]');
`);
    chmodSync(gh, 0o755);
    const stdout = execFileSync('node', [SCRIPT, out, '--repo', 'o/r'], { encoding: 'utf8', env: { PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'fake-token-for-test' } });
    assert.ok(!stdout.includes('fake-token-for-test'));
    const c = JSON.parse(stdout);
    assert.equal(c.issues, 1);
    assert.equal(c.pullRequestsSkipped, 1);
    assert.deepEqual(readdirSync(join(out, 'issues')), ['1.json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
