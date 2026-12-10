// Tests scripts/kb/verify-snapshot.sh on tiny fake archives in a temp folder.
// Never touches the real snapshot tarballs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = new URL('../scripts/kb/verify-snapshot.sh', import.meta.url).pathname;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function makeFolder() {
  const dir = mkdtempSync(join(tmpdir(), 'verify-snapshot-'));
  const a = Buffer.from('fake archive one');
  const b = Buffer.from('fake archive two');
  writeFileSync(join(dir, 'one.tar.gz'), a);
  writeFileSync(join(dir, 'two.tar.gz'), b);
  writeFileSync(join(dir, 'SHA256SUMS'), `${sha(a)}  one.tar.gz\n${sha(b)}  two.tar.gz\n`);
  return dir;
}

const run = (dir) => spawnSync('sh', [script, dir], { encoding: 'utf8' });

test('passes when every hash matches', () => {
  const dir = makeFolder();
  try {
    const r = run(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /one\.tar\.gz: OK/);
    assert.match(r.stdout, /two\.tar\.gz: OK/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fails when one byte is changed', () => {
  const dir = makeFolder();
  try {
    const bytes = readFileSync(join(dir, 'two.tar.gz'));
    bytes[0] ^= 0xff;
    writeFileSync(join(dir, 'two.tar.gz'), bytes);
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /one\.tar\.gz: OK/);
    assert.match(r.stdout, /two\.tar\.gz: FAILED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fails when a listed file is missing', () => {
  const dir = makeFolder();
  try {
    rmSync(join(dir, 'one.tar.gz'));
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /one\.tar\.gz: MISSING/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fails when SHA256SUMS is missing, and on a bad folder', () => {
  const dir = makeFolder();
  try {
    rmSync(join(dir, 'SHA256SUMS'));
    assert.equal(run(dir).status, 1);
    assert.equal(run(join(dir, 'nope')).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
