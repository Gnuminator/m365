// Tests for scripts/kb/audit-start.mjs: an auditor who helped write the batch is refused (issue #450).
// No network and no real git: records are written to a temp folder, git history is a fake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditStart, conflictsFor, gitHistory, identities, parseBatch, recordFile } from '../scripts/kb/audit-start.mjs';

const AUTHOR_SESSION = 'session_01AuthorSessionAAAAAAAA';
const AUDITOR_SESSION = 'session_01AuditorSessionBBBBBBBB';

function makeKb() {
  const kb = mkdtempSync(join(tmpdir(), 'audit-start-'));
  mkdirSync(join(kb, 'knowledge'), { recursive: true });
  mkdirSync(join(kb, 'facts'), { recursive: true });
  mkdirSync(join(kb, 'samples', 'knowledge'), { recursive: true });
  writeFileSync(join(kb, 'knowledge', 'k-one.json'), JSON.stringify({ authors: [{ kind: 'agent', ref: `worker ${AUTHOR_SESSION}, task 12` }] }));
  writeFileSync(join(kb, 'knowledge', 'k-two.json'), JSON.stringify({ authors: [{ kind: 'human', ref: 'Dana Example' }] }));
  writeFileSync(join(kb, 'facts', 'f-one.json'), JSON.stringify({ extracted: { method: 'agent-reading', by: `reader ${AUTHOR_SESSION}`, on: '2026-12-03' } }));
  writeFileSync(join(kb, 'samples', 'knowledge', 'k-sample.json'), JSON.stringify({ authors: [{ kind: 'agent', ref: 'sample writer' }] }));
  return kb;
}

// A fake git: commit log text per file name, in the format audit-start asks for.
function fakeGit(byFile = {}) {
  return (args) => {
    const file = args[args.length - 1];
    const key = Object.keys(byFile).find((k) => file.endsWith(k));
    return (byFile[key] || []).map((c) => `${c.name}\x1f${c.email}\x1f${c.body || 'a commit'}\x1e`).join('\n');
  };
}

const auditor = { sessions: [AUDITOR_SESSION], login: 'auditor-login' };

test('authors absent: an auditor who wrote nothing may start', () => {
  const kb = makeKb();
  const r = auditStart(['knowledge/k-two'], auditor, kb, { git: fakeGit({}) });
  assert.equal(r.code, 0);
  assert.equal(r.report.ok, true);
  assert.deepEqual(r.report.conflicts, []);
});

test('authors present: the author session is refused, by the authors field', () => {
  const kb = makeKb();
  const r = auditStart(['knowledge/k-one', 'knowledge/k-two'], { sessions: [AUTHOR_SESSION], login: 'someone' }, kb, { git: fakeGit({}) });
  assert.equal(r.code, 1);
  assert.equal(r.report.conflicts.length, 1);
  assert.equal(r.report.conflicts[0].record, 'knowledge/k-one');
  assert.equal(r.report.conflicts[0].source, 'authors field');
});

test('a fact is refused by its extracted.by field', () => {
  const kb = makeKb();
  const r = auditStart(['fact/f-one'], { sessions: [AUTHOR_SESSION], login: null }, kb, { git: fakeGit({}) });
  assert.equal(r.code, 1);
  assert.equal(r.report.conflicts[0].source, 'extracted.by field');
});

test('the same session is found even when written with another prefix (cse_ against session_)', () => {
  const kb = makeKb();
  const r = auditStart(['knowledge/k-one'], { sessions: ['cse_01AuthorSessionAAAAAAAA'], login: null }, kb, { git: fakeGit({}) });
  assert.equal(r.code, 1);
});

test('the same session is found in a git commit trailer', () => {
  const kb = makeKb();
  const git = fakeGit({ 'k-two.json': [{ name: 'Claude', email: 'noreply@anthropic.com', body: `Add k-two\n\nClaude-Session: https://claude.ai/code/${AUDITOR_SESSION}` }] });
  const r = auditStart(['knowledge/k-two'], auditor, kb, { git });
  assert.equal(r.code, 1);
  assert.equal(r.report.conflicts[0].why, 'same session id in commit message');
});

test('the same login is found as a git author, by name, email name and noreply address', () => {
  const kb = makeKb();
  for (const c of [
    { name: 'auditor-login', email: 'x@example.com' },
    { name: 'Some Name', email: 'auditor-login@example.com' },
    { name: 'Some Name', email: '123456+auditor-login@users.noreply.github.com' },
  ]) {
    const r = auditStart(['knowledge/k-two'], auditor, kb, { git: fakeGit({ 'k-two.json': [c] }) });
    assert.equal(r.code, 1, JSON.stringify(c));
  }
});

test('a different login and session in git history is fine', () => {
  const kb = makeKb();
  const git = fakeGit({ 'k-two.json': [{ name: 'Claude', email: 'noreply@anthropic.com', body: `x\n\nClaude-Session: ${AUTHOR_SESSION}` }] });
  const r = auditStart(['knowledge/k-two'], auditor, kb, { git });
  assert.equal(r.code, 0);
});

test('a login that is only part of another word is not a conflict', () => {
  const found = conflictsFor('knowledge/x', [{ source: 'authors field', text: 'worker for bob-the-builder' }], [], { sessions: [], login: 'bob' });
  assert.deepEqual(found, []);
  const word = conflictsFor('knowledge/x', [{ source: 'authors field', text: 'PR by bob, task 3' }], [], { sessions: [], login: 'bob' });
  assert.equal(word.length, 1);
});

test('one conflicting record refuses the whole batch', () => {
  const kb = makeKb();
  const r = auditStart(['knowledge/k-two', 'knowledge/k-sample', 'knowledge/k-one'], { sessions: [AUTHOR_SESSION], login: null }, kb, { git: fakeGit({}) });
  assert.equal(r.code, 1);
  assert.equal(r.report.checked.length, 3);
});

test('the check cannot run: unknown record, empty batch, no identity, short session id', () => {
  const kb = makeKb();
  assert.equal(auditStart(['knowledge/missing'], auditor, kb, { git: fakeGit({}) }).code, 2);
  assert.equal(auditStart(['../etc/passwd'], auditor, kb, { git: fakeGit({}) }).code, 2);
  assert.equal(auditStart([], auditor, kb, { git: fakeGit({}) }).code, 2);
  assert.equal(auditStart(['knowledge/k-two'], { sessions: [undefined, ''], login: null }, kb, { git: fakeGit({}) }).code, 2);
  assert.equal(auditStart(['knowledge/k-two'], { sessions: ['abc'], login: null }, kb, { git: fakeGit({}) }).code, 2);
});

test('a git failure is code 2, never a pass', () => {
  const kb = makeKb();
  const r = auditStart(['knowledge/k-two'], auditor, kb, { git: () => { throw new Error('not a git repository'); } });
  assert.equal(r.code, 2);
});

test('unknown login is reported as a warning and the session check still runs', () => {
  const kb = makeKb();
  const ok = auditStart(['knowledge/k-two'], { sessions: [AUDITOR_SESSION], login: null }, kb, { git: fakeGit({}) });
  assert.equal(ok.code, 0);
  assert.match(ok.report.warnings[0], /login unknown/);
});

test('git is asked without merge commits and without shell', () => {
  let seen;
  gitHistory('content/kb/knowledge/k-two.json', (args) => { seen = args; return ''; });
  assert.ok(seen.includes('--no-merges'));
  assert.equal(seen[0], 'log');
});

test('batch parsing: spaces, commas, @file, duplicates', () => {
  const files = { 'list.txt': '# batch\nknowledge/a\n\nfact/b\n' };
  assert.deepEqual(parseBatch(['knowledge/a,fact/b', 'knowledge/a']), ['knowledge/a', 'fact/b']);
  assert.deepEqual(parseBatch(['@list.txt'], (p) => files[p]), ['knowledge/a', 'fact/b']);
});

test('records are found in the kb folder and in samples, and only with a clean id', () => {
  const kb = makeKb();
  assert.ok(recordFile('knowledge/k-one', kb));
  assert.ok(recordFile('knowledge/k-sample', kb));
  assert.equal(recordFile('knowledge/..', kb), null);
  assert.equal(recordFile('thing/k-one', kb), null);
});

test('identities ignore ids that are too short', () => {
  assert.deepEqual(identities(['abc', '', null]), []);
  assert.ok(identities(['session_01AbCdEfGh']).includes('01abcdefgh'));
});
