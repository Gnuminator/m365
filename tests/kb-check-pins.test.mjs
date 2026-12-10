import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkPin, checkAll, format, licencePath, ghBackend, cloneBackend, loadPins } from '../scripts/kb/check-pins.mjs';

const SHA = 'a'.repeat(40);
const pin = (over = {}) => ({
  id: 'demo-aaaaaaaa',
  repo: 'Example/demo',
  commit: SHA,
  pathScope: ['docs/one', 'docs/two/'],
  licenceUrl: `https://github.com/Example/demo/blob/${SHA}/LICENSE`,
  ...over,
});

// Fixture backend: a set of "repo@sha" commits and "repo@sha:path" paths that exist.
const fake = (commits, paths) => ({
  commitExists: (repo, sha) => ({ ok: commits.has(`${repo}@${sha}`), detail: 'fixture' }),
  pathExists: (repo, sha, p) => ({ ok: paths.has(`${repo}@${sha}:${p}`), detail: 'fixture' }),
});
const good = fake(new Set([`Example/demo@${SHA}`]), new Set([`Example/demo@${SHA}:docs/one`, `Example/demo@${SHA}:docs/two`, `Example/demo@${SHA}:LICENSE`]));

test('licencePath reads the path from a blob url for the same repo and commit', () => {
  assert.equal(licencePath(pin()), 'LICENSE');
  assert.equal(licencePath(pin({ licenceUrl: `https://github.com/Example/demo/blob/${SHA}/legal/LICENSE-CODE` })), 'legal/LICENSE-CODE');
});

test('licencePath refuses another commit, another repo, a missing url and odd paths', () => {
  assert.equal(licencePath(pin({ licenceUrl: `https://github.com/Example/demo/blob/${'b'.repeat(40)}/LICENSE` })), null);
  assert.equal(licencePath(pin({ licenceUrl: `https://github.com/Other/demo/blob/${SHA}/LICENSE` })), null);
  assert.equal(licencePath(pin({ licenceUrl: undefined })), null);
  assert.equal(licencePath(pin({ licenceUrl: `https://github.com/Example/demo/blob/${SHA}/../x` })), null);
});

test('a pin whose commit, paths and licence all exist passes', () => {
  const r = checkPin(pin(), good);
  assert.equal(r.ok, true);
  assert.equal(r.checks.length, 4); // commit, two paths, licence
});

test('a missing commit breaks the pin', () => {
  const r = checkPin(pin(), fake(new Set(), new Set()));
  assert.equal(r.ok, false);
  assert.equal(r.checks[0].name, 'commit');
  assert.equal(r.checks[0].ok, false);
});

test('a missing path breaks the pin and names the path', () => {
  const b = fake(new Set([`Example/demo@${SHA}`]), new Set([`Example/demo@${SHA}:docs/one`, `Example/demo@${SHA}:LICENSE`]));
  const r = checkPin(pin(), b);
  assert.equal(r.ok, false);
  assert.deepEqual(r.checks.filter((c) => !c.ok).map((c) => c.name), ['path docs/two/']);
});

test('a missing licence file breaks the pin', () => {
  const b = fake(new Set([`Example/demo@${SHA}`]), new Set([`Example/demo@${SHA}:docs/one`, `Example/demo@${SHA}:docs/two`]));
  const r = checkPin(pin(), b);
  assert.equal(r.ok, false);
  assert.match(r.checks.at(-1).name, /licence file LICENSE/);
});

test('bad data is broken, not a crash: bad repo, short commit, empty scope, no licence url', () => {
  assert.equal(checkPin(pin({ repo: 'nope' }), good).ok, false);
  assert.equal(checkPin(pin({ commit: 'abc' }), good).ok, false);
  assert.equal(checkPin(pin({ pathScope: [] }), good).ok, false);
  assert.equal(checkPin(pin({ licenceUrl: undefined }), good).ok, false);
  assert.equal(checkPin(pin({ pathScope: ['../x'] }), good).ok, false);
});

test('format shows each pin and a total, with BROKEN for failures', () => {
  const out = format(checkAll([pin(), pin({ id: 'bad-bbbbbbbb' })], fake(new Set([`Example/demo@${SHA}`]), new Set([`Example/demo@${SHA}:docs/one`, `Example/demo@${SHA}:docs/two`, `Example/demo@${SHA}:LICENSE`]))));
  assert.match(out, /2 pins checked, 0 broken/);
  const bad = format(checkAll([pin()], fake(new Set(), new Set())));
  assert.match(bad, /BROKEN demo-aaaaaaaa/);
  assert.match(bad, /1 pins checked, 1 broken/);
});

test('ghBackend builds REST endpoints, encodes paths, and passes the answer through', () => {
  const asked = [];
  const b = ghBackend((e) => {
    asked.push(e);
    return { ok: true, detail: 'found' };
  });
  b.commitExists('Example/demo', SHA);
  b.pathExists('Example/demo', SHA, 'docs/a b/c');
  assert.deepEqual(asked, [`repos/Example/demo/commits/${SHA}`, `repos/Example/demo/contents/docs/a%20b/c?ref=${SHA}`]);
});

test('cloneBackend: no clone counts as broken; a real tiny clone passes and fails correctly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'checkpins-'));
  assert.equal(cloneBackend(dir).commitExists('Example/demo', SHA).ok, false);
  const repo = join(dir, 'Example__demo');
  mkdirSync(join(repo, 'docs', 'one'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'one', 'a.md'), 'x\n');
  writeFileSync(join(repo, 'LICENSE'), 'MIT\n');
  const sh = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd: repo, encoding: 'utf8' }).trim();
  sh('init', '-q');
  sh('add', '-A');
  sh('commit', '-q', '-m', 'first');
  const head = sh('rev-parse', 'HEAD');
  const b = cloneBackend(dir);
  assert.equal(b.commitExists('Example/demo', head).ok, true);
  assert.equal(b.commitExists('Example/demo', SHA).ok, false);
  assert.equal(b.pathExists('Example/demo', head, 'docs/one').ok, true);
  assert.equal(b.pathExists('Example/demo', head, 'docs/two').ok, false);
  const p = pin({ commit: head, pathScope: ['docs/one'], licenceUrl: `https://github.com/Example/demo/blob/${head}/LICENSE` });
  assert.equal(checkPin(p, b).ok, true);
});

test('the three real pins load and have well formed commits', () => {
  const pins = loadPins(new URL('../content/kb/pins/', import.meta.url).pathname);
  assert.ok(pins.length >= 3);
  for (const p of pins) {
    // Live-capture pins have no repo, commit or licence URL (schema: pinKind live-capture).
    if (p.pinKind === 'live-capture') continue;
    assert.notEqual(licencePath(p), null, `${p.id} licenceUrl`);
  }
});
