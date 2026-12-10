// Tests for scripts/kb/pin-status.mjs. No network: a fake fetch answers from fixtures (issue #410).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lookupRepo, checkPin, checkAll, needsPerson, nextLastSeen, loadPins, writeLastSeen } from '../scripts/kb/pin-status.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/kb/pin-status-${name}.json`, import.meta.url), 'utf8'));

function respond(f) {
  return { status: f.status, headers: { get: (k) => f.headers[k.toLowerCase()] ?? null }, json: async () => f.body };
}

// Fake fetch: the first request gets the fixture, a follow-up to its redirect target gets fixture.target.
function fakeFetch(name) {
  const f = fixture(name);
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    return respond(calls.length === 1 ? f : f.target);
  };
  fn.calls = calls;
  return fn;
}

const pin = { id: 'entra-docs-670712f0', repo: 'MicrosoftDocs/entra-docs', status: 'closed-to-contributions', lastSeenLive: '2026-12-03' };
const TODAY = '2026-12-10';

test('live repo: found live, no person needed, lastSeenLive moves to today', async () => {
  const r = await checkPin(pin, fakeFetch('live'), TODAY);
  assert.equal(r.found, 'live');
  assert.equal(r.previous, 'closed-to-contributions');
  assert.equal(r.needsPerson, false);
  assert.equal(r.newLastSeenLive, TODAY);
});

test('archived repo is reported, needs a person, and is still readable today', async () => {
  const r = await checkPin(pin, fakeFetch('archived'), TODAY);
  assert.equal(r.found, 'archived');
  assert.equal(r.needsPerson, true);
  assert.equal(r.newLastSeenLive, TODAY);
});

test('404 is gone, never retired, and lastSeenLive stays', async () => {
  const r = await checkPin(pin, fakeFetch('not-found'), TODAY);
  assert.equal(r.found, 'gone');
  assert.match(r.detail, /not proof of retired/);
  assert.equal(r.needsPerson, true);
  assert.equal(r.newLastSeenLive, '2026-12-03');
});

test('a redirect is renamed and the new full name is read from the target', async () => {
  const fetchFn = fakeFetch('renamed');
  const r = await checkPin(pin, fetchFn, TODAY);
  assert.equal(r.found, 'renamed');
  assert.equal(r.newName, 'MicrosoftDocs/entra-docs-new');
  assert.equal(r.needsPerson, true);
  assert.equal(fetchFn.calls.length, 2);
  assert.equal(fetchFn.calls[0].opts.redirect, 'manual');
});

test('rate limit is its own answer, not gone, and moves nothing', async () => {
  const r = await checkPin(pin, fakeFetch('rate-limited'), TODAY);
  assert.equal(r.found, 'rate-limited');
  assert.notEqual(r.found, 'gone');
  assert.equal(r.newLastSeenLive, '2026-12-03');
  assert.equal(r.needsPerson, true);
});

test('a plain 403 without rate limit headers is an error, not rate-limited and not gone', async () => {
  const r = await lookupRepo('MicrosoftDocs/entra-docs', fakeFetch('forbidden'));
  assert.equal(r.found, 'error');
});

test('a network failure is an error and never throws', async () => {
  const r = await lookupRepo('MicrosoftDocs/entra-docs', async () => { throw new Error('offline'); });
  assert.equal(r.found, 'error');
  assert.match(r.detail, /offline/);
});

test('the request is unauthenticated and asks only for the repo', async () => {
  const fetchFn = fakeFetch('live');
  await lookupRepo('MicrosoftDocs/entra-docs', fetchFn);
  assert.equal(fetchFn.calls[0].url, 'https://api.github.com/repos/MicrosoftDocs/entra-docs');
  assert.equal(Object.keys(fetchFn.calls[0].opts.headers).some((k) => k.toLowerCase() === 'authorization'), false);
});

test('a bad repo field is an error and asks nothing', async () => {
  const fetchFn = fakeFetch('live');
  const r = await lookupRepo('../etc/passwd', fetchFn);
  assert.equal(r.found, 'error');
  assert.equal(fetchFn.calls.length, 0);
});

test('needsPerson: a retired pin that is live again needs a person, a live pin does not', () => {
  assert.equal(needsPerson('retired', 'live'), true);
  assert.equal(needsPerson('live', 'live'), false);
  assert.equal(needsPerson('live', 'gone'), true);
});

test('nextLastSeen never moves backwards', () => {
  assert.equal(nextLastSeen({ lastSeenLive: '2027-01-01' }, 'live', TODAY), '2027-01-01');
});

test('--write moves only lastSeenLive and never sets status', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pins-'));
  const file = join(dir, 'entra-docs-670712f0.json');
  writeFileSync(file, `${JSON.stringify({ ...pin, retrieved: '2026-12-03' }, null, 2)}\n`);
  const entries = loadPins(dir);
  const results = await checkAll(entries, fakeFetch('live'), TODAY);
  assert.equal(writeLastSeen(entries, results), 1);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(after.lastSeenLive, TODAY);
  assert.equal(after.status, 'closed-to-contributions');
  // a 404 changes nothing on disk
  const entries2 = loadPins(dir);
  const results2 = await checkAll(entries2, fakeFetch('not-found'), '2026-12-20');
  assert.equal(writeLastSeen(entries2, results2), 0);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).lastSeenLive, TODAY);
});
