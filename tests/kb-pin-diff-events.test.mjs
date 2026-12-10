import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { kindFor, buildCandidates, run, hasDeprecationWord } from '../scripts/kb/extractors/pin-diff-events.mjs';

const sh = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

test('kind rule: new file is new, deprecation word in removed lines is deprecation, else changed', () => {
  assert.equal(kindFor('added', ['This is deprecated']), 'new');
  assert.equal(kindFor('changed', ['The old API is Deprecated.']), 'deprecation');
  assert.equal(kindFor('changed', ['Support ends: End of Support in June']), 'deprecation');
  assert.equal(kindFor('changed', ['This tool is retired']), 'deprecation');
  assert.equal(kindFor('changed', ['Feature is no longer available']), 'deprecation');
  assert.equal(kindFor('changed', ['plain edit']), 'changed');
  assert.equal(kindFor('changed', []), 'changed');
  assert.equal(kindFor('removed', ['deprecated']), 'changed');
  assert.equal(kindFor('renamed', []), 'changed');
  assert.equal(hasDeprecationWord(['nothing here']), false);
});

const diff = {
  pin: 'fixture-pin',
  repo: 'example/fixture',
  from: 'a'.repeat(40),
  to: 'b'.repeat(40),
  paths: ['docs'],
  files: [
    { path: 'docs/fresh.md', status: 'added', added: 2, removed: 0 },
    { path: 'docs/keep.md', status: 'changed', added: 2, removed: 1 },
    { path: 'docs/bad name.md', status: 'changed', added: 1, removed: 1 },
    { path: 'docs/bin.dat', status: 'added', added: null, removed: null },
  ],
};
const base = { diff, services: ['intune'], published: '2026-12-01', retrieved: '2026-12-04T10:00:00Z' };

test('fixture diff gives expected candidates, all leads, no file text, odd path dropped and counted', () => {
  const { candidates, dropped } = buildCandidates({ ...base, removedByPath: new Map([['docs/keep.md', ['The setting is deprecated']]]) });
  assert.deepEqual(dropped, [{ path: 'docs/bad name.md', reason: 'path-not-plain' }]);
  assert.equal(candidates.length, 3);
  const byPath = Object.fromEntries(candidates.map((c) => [c.pin.path, c]));
  assert.equal(byPath['docs/fresh.md'].kind, 'new');
  assert.equal(byPath['docs/keep.md'].kind, 'deprecation');
  assert.equal(byPath['docs/bin.dat'].kind, 'new');
  for (const c of candidates) {
    assert.equal(c.status, 'lead');
    assert.equal(c.tier, 1);
    assert.deepEqual(c.affects, []);
    assert.match(c.sourceUrl, /^https:\/\/github\.com\/example\/fixture\/blob\/b{40}\/docs\//);
    assert.ok(c.id.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id));
    assert.ok(!JSON.stringify(c).includes('deprecated'), 'file text must not be copied');
  }
  assert.match(byPath['docs/bin.dat'].summary, /binary file/);
  assert.deepEqual(candidates.map((c) => c.id), [...candidates.map((c) => c.id)].sort());
});

test('same input gives the same candidates', () => {
  const a = JSON.stringify(buildCandidates(base).candidates);
  assert.equal(a, JSON.stringify(buildCandidates(base).candidates));
});

test('unknown service is an error', () => {
  assert.throws(() => buildCandidates({ ...base, services: ['nope'] }), /services/);
  assert.throws(() => buildCandidates({ ...base, services: [] }), /services/);
});

test('end to end on a temp git repo writes candidates and summary under the out folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pde-'));
  try {
    const repo = join(dir, 'repo');
    const pins = join(dir, 'pins');
    mkdirSync(repo);
    mkdirSync(pins);
    sh(repo, 'init', '-q');
    mkdirSync(join(repo, 'docs'));
    writeFileSync(join(repo, 'docs', 'keep.md'), 'one\nThis is supported\nthree\n');
    writeFileSync(join(repo, 'docs', 'plain.md'), 'a\nb\n');
    sh(repo, 'add', '-A');
    sh(repo, 'commit', '-q', '-m', 'first');
    const from = sh(repo, 'rev-parse', 'HEAD');
    writeFileSync(join(repo, 'docs', 'keep.md'), 'one\nThis feature is no longer supported\nthree\n');
    writeFileSync(join(repo, 'docs', 'plain.md'), 'a\nc\n');
    writeFileSync(join(repo, 'docs', 'fresh.md'), 'new\n');
    sh(repo, 'add', '-A');
    sh(repo, 'commit', '-q', '-m', 'second');
    const to = sh(repo, 'rev-parse', 'HEAD');
    writeFileSync(join(pins, 'fixture-pin.json'), JSON.stringify({ type: 'source-pin', id: 'fixture-pin', repo: 'example/fixture', pathScope: ['docs/'] }));
    const out = join(dir, 'staging');
    const r = run({ pin: 'fixture-pin', from, to, repoDir: repo, pinsDir: pins, services: ['intune'], published: '2026-12-01', retrieved: '2026-12-04T10:00:00Z', outDir: out });
    const kinds = Object.fromEntries(r.candidates.map((c) => [c.pin.path, c.kind]));
    assert.deepEqual(kinds, { 'docs/fresh.md': 'new', 'docs/keep.md': 'changed', 'docs/plain.md': 'changed' });
    assert.equal(r.summary.candidates, 3);
    const files = readdirSync(join(r.dir, 'candidates'));
    assert.equal(files.length, 3);
    assert.equal(JSON.parse(readFileSync(join(r.dir, 'summary.json'), 'utf8')).exit, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
