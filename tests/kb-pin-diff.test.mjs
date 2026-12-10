import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pinDiff, cleanPath } from '../scripts/kb/pin-diff.mjs';

// A tiny git repo built in a temp dir. The real snapshot is never used. No network.
const sh = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

function build() {
  const dir = mkdtempSync(join(tmpdir(), 'pindiff-'));
  const repo = join(dir, 'repo');
  const pins = join(dir, 'pins');
  mkdirSync(repo);
  mkdirSync(pins);
  sh(repo, 'init', '-q');
  mkdirSync(join(repo, 'docs'));
  mkdirSync(join(repo, 'other'));
  const body = Array.from({ length: 20 }, (_, i) => `line ${i} of a file that is long enough to be detected as a rename`).join('\n') + '\n';
  writeFileSync(join(repo, 'docs', 'keep.md'), 'one\ntwo\nthree\n');
  writeFileSync(join(repo, 'docs', 'old-name.md'), body);
  writeFileSync(join(repo, 'docs', 'gone.md'), 'bye\n');
  writeFileSync(join(repo, 'other', 'outside.md'), 'x\n');
  sh(repo, 'add', '-A');
  sh(repo, 'commit', '-q', '-m', 'first');
  const from = sh(repo, 'rev-parse', 'HEAD');
  writeFileSync(join(repo, 'docs', 'keep.md'), 'one\nTWO\nthree\nfour\n'); // 2 added, 1 removed
  renameSync(join(repo, 'docs', 'old-name.md'), join(repo, 'docs', 'new-name.md'));
  rmSync(join(repo, 'docs', 'gone.md'));
  writeFileSync(join(repo, 'docs', 'fresh.md'), 'a\nb\n');
  writeFileSync(join(repo, 'docs', 'bin.dat'), Buffer.from([0, 1, 2, 3, 0, 255]));
  writeFileSync(join(repo, 'other', 'outside.md'), 'changed outside scope\n');
  sh(repo, 'add', '-A');
  sh(repo, 'commit', '-q', '-m', 'second');
  const to = sh(repo, 'rev-parse', 'HEAD');
  writeFileSync(join(pins, 'fixture-pin.json'), JSON.stringify({ type: 'source-pin', id: 'fixture-pin', repo: 'example/fixture', pathScope: ['docs/'] }));
  return { dir, repo, pins, from, to };
}

test('lists added, changed, removed and renamed files, sorted, inside the pin scope only', () => {
  const f = build();
  try {
    const r = pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins });
    assert.deepEqual(r.files.map((x) => [x.path, x.status]), [
      ['docs/bin.dat', 'added'],
      ['docs/fresh.md', 'added'],
      ['docs/gone.md', 'removed'],
      ['docs/keep.md', 'changed'],
      ['docs/new-name.md', 'renamed'],
    ]);
    assert.deepEqual(r.summary, { added: 2, changed: 1, removed: 1, renamed: 1 });
    assert.equal(r.repo, 'example/fixture');
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('a rename keeps the old path and no changed lines', () => {
  const f = build();
  try {
    const r = pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins });
    const ren = r.files.find((x) => x.status === 'renamed');
    assert.equal(ren.oldPath, 'docs/old-name.md');
    assert.equal(ren.path, 'docs/new-name.md');
    assert.deepEqual([ren.added, ren.removed], [0, 0]);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('lines changed per file, and null for a binary file', () => {
  const f = build();
  try {
    const r = pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins });
    const get = (p) => r.files.find((x) => x.path === p);
    assert.deepEqual([get('docs/keep.md').added, get('docs/keep.md').removed], [2, 1]);
    assert.deepEqual([get('docs/fresh.md').added, get('docs/fresh.md').removed], [2, 0]);
    assert.deepEqual([get('docs/gone.md').added, get('docs/gone.md').removed], [0, 1]);
    assert.deepEqual([get('docs/bin.dat').added, get('docs/bin.dat').removed], [null, null]);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('output is stable: two runs give identical JSON', () => {
  const f = build();
  try {
    const a = JSON.stringify(pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins }));
    const b = JSON.stringify(pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins }));
    assert.equal(a, b);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('optional paths narrow the result and must be inside the pin scope', () => {
  const f = build();
  try {
    const r = pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, paths: ['docs/keep.md'], repoDir: f.repo, pinsDir: f.pins });
    assert.deepEqual(r.files.map((x) => x.path), ['docs/keep.md']);
    assert.throws(() => pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, paths: ['other/outside.md'], repoDir: f.repo, pinsDir: f.pins }), /outside the pin's pathScope/);
    assert.throws(() => pinDiff({ pin: 'fixture-pin', from: f.from, to: f.to, paths: ['docs/../other'], repoDir: f.repo, pinsDir: f.pins }), /plain relative path/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('bad input is refused: option-like commit, branch name, unknown pin, missing clone', () => {
  const f = build();
  try {
    const base = { pin: 'fixture-pin', from: f.from, to: f.to, repoDir: f.repo, pinsDir: f.pins };
    assert.throws(() => pinDiff({ ...base, from: '--output=/tmp/x' }), /commit id in hex/);
    assert.throws(() => pinDiff({ ...base, to: 'main' }), /commit id in hex/);
    assert.throws(() => pinDiff({ ...base, pin: 'nope' }), /no pin record/);
    assert.throws(() => pinDiff({ ...base, pin: '../x' }), /plain slug/);
    assert.throws(() => pinDiff({ ...base, repoDir: join(f.dir, 'missing') }), /local clone/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('cleanPath is strict', () => {
  for (const bad of ['', '/a', 'a/../b', './a', 'a//b', 'a\\b']) assert.equal(cleanPath(bad), false, bad);
  assert.equal(cleanPath('docs/a.md'), true);
});
