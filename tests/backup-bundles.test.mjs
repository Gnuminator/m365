import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, truncateSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Throwaway repos in a temp dir stand in for GitHub through BUNDLE_SOURCE_BASE. No network.
const SCRIPT = new URL('../scripts/backup/bundles.sh', import.meta.url).pathname;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }).trim();

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'bundles-'));
  const src = join(dir, 'src');
  const repoDir = join(src, 'acme', 'one.git');
  mkdirSync(repoDir, { recursive: true });
  git(repoDir, 'init', '-q');
  for (let i = 0; i < 5; i++) {
    writeFileSync(join(repoDir, `f${i}.txt`), `file ${i}\n`.repeat(200) + String(Math.random()));
    git(repoDir, 'add', '-A');
    git(repoDir, 'commit', '-q', '-m', `commit ${i}`);
  }
  git(repoDir, 'branch', 'side');
  git(repoDir, 'tag', 'v1');
  return { dir, src, target: join(dir, 'out'), head: git(repoDir, 'rev-parse', 'HEAD') };
}

const run = (f, ...args) => spawnSync('sh', [SCRIPT, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: f.dir, BUNDLE_SOURCE_BASE: f.src, BUNDLE_STAMP: '20261203T000000Z' } });

test('makes a bundle with full history that verifies, and lists its checksum', () => {
  const f = fixture();
  try {
    const r = run(f, f.target, 'acme/one');
    assert.equal(r.status, 0, r.stderr);
    const bundle = join(f.target, 'acme-one-20261203T000000Z.bundle');
    assert.ok(statSync(bundle).size > 0);
    assert.match(r.stdout, /verified:/);
    // The bundle carries every branch, the tag and the whole history.
    const heads = execFileSync('git', ['bundle', 'list-heads', bundle], { encoding: 'utf8' });
    assert.ok(heads.includes(f.head) && heads.includes('refs/tags/v1') && heads.includes('refs/heads/side'));
    const sums = readFileSync(join(f.target, 'SHA256SUMS'), 'utf8');
    assert.match(sums, /^[0-9a-f]{64} +acme-one-20261203T000000Z\.bundle$/m);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('--verify fails on a truncated bundle', () => {
  const f = fixture();
  try {
    assert.equal(run(f, f.target, 'acme/one').status, 0);
    const bundle = join(f.target, 'acme-one-20261203T000000Z.bundle');
    assert.equal(run(f, '--verify', bundle).status, 0);
    truncateSync(bundle, Math.floor(statSync(bundle).size / 2));
    const r = run(f, '--verify', bundle);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /VERIFY FAILED/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('a repo that can not be cloned fails the run and leaves no bundle for it', () => {
  const f = fixture();
  try {
    const r = run(f, f.target, 'acme/missing', 'acme/one');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /CLONE FAILED: acme\/missing/);
    const files = readdirSync(f.target).filter((n) => n.endsWith('.bundle'));
    assert.deepEqual(files, ['acme-one-20261203T000000Z.bundle']);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('bad repo names are refused before any clone', () => {
  const f = fixture();
  try {
    for (const bad of ['../x/y', '/abs/path', 'one', 'a/b/c', '--upload-pack=x/y']) {
      const r = run(f, f.target, bad);
      assert.equal(r.status, 1, bad);
      assert.match(r.stderr, /refusing repo name|repo must be owner\/name/, bad);
    }
    assert.ok(!existsSync(join(f.target, 'SHA256SUMS')));
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('the script holds no token and the token is not echoed', () => {
  const text = readFileSync(SCRIPT, 'utf8');
  assert.ok(!/ghp_|github_pat_|gho_/.test(text));
  const f = fixture();
  try {
    const r = spawnSync('sh', [SCRIPT, f.target, 'acme/one'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: f.dir, BUNDLE_SOURCE_BASE: f.src, GH_TOKEN: 'fake-token-for-test' } });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stdout.includes('fake-token-for-test') && !r.stderr.includes('fake-token-for-test'));
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});
