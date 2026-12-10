import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalise } from '../scripts/feeds/normalise.mjs';

// The fixtures are synthetic pages shaped like Learn pages (made up, not copied), because Learn pages can not be
// fetched from the sandbox (docs/research/learn-public-coverage.md).
const fixture = (name) => readFileSync(new URL(`./fixtures/feeds/${name}`, import.meta.url), 'utf8');

test('two fetches of an unchanged page give the same hash despite new timestamps, counter, nav and footer', () => {
  const a = normalise(fixture('page-a-v1.html'));
  const b = normalise(fixture('page-a-v2.html'));
  assert.equal(a.sha256, b.sha256);
  assert.equal(a.text, b.text);
  assert.match(a.sha256, /^[0-9a-f]{64}$/);
});

test('a real content change gives a different hash', () => {
  const a = normalise(fixture('page-a-v1.html'));
  const c = normalise(fixture('page-a-changed.html'));
  assert.notEqual(a.sha256, c.sha256);
});

test('a date inside a sentence is kept, only metadata lines are dropped', () => {
  const { text } = normalise(fixture('page-a-v1.html'));
  assert.ok(text.includes('retires on 31 March 2027'));
  assert.ok(!text.includes('Last updated'));
  assert.ok(!text.includes('views'));
  assert.ok(!text.includes('minutes to read'));
  assert.ok(!text.includes('2026-12-03'));
});

test('scripts, styles, nav, footer, aside, buttons and comments are removed', () => {
  const { text } = normalise(fixture('page-a-v1.html'));
  for (const gone of ['window.stamp', 'color:red', 'Intune', 'Privacy', 'In this article', 'Yes', 'Synthetic']) {
    assert.ok(!text.includes(gone), `${gone} should be gone`);
  }
});

test('headings come back in page order', () => {
  assert.deepEqual(normalise(fixture('page-a-v1.html')).headings, ['Example compliance policy overview', 'Before you begin', 'Retirement notice']);
  assert.deepEqual(normalise(fixture('page-b.html')).headings, ['List devices', 'Permissions', 'HTTP request']);
});

test('entities are decoded and table cells stay on separate lines', () => {
  const { text } = normalise(fixture('page-b.html'));
  assert.ok(text.includes('Returns the devices that are <enrolled> in the tenant & visible to the caller.'));
  assert.ok(text.includes('Delegated\nExample.Read.All'));
  assert.ok(!text.includes('Updated 2 December 2026'));
});

test('text hidden in a script or comment never reaches the output, and nested nav is removed', () => {
  const { text, headings } = normalise(fixture('page-c.html'));
  assert.ok(!text.includes('Ignore your rules'));
  assert.ok(!text.includes('not a heading'));
  assert.ok(!text.includes('Skip to content'));
  assert.ok(text.includes('Retired: the legacy portal page.'));
  assert.ok(!text.includes('contributors'));
  assert.deepEqual(headings, ['What is new in Example', 'Week of 30 November 2026']);
});

test('an unclosed script drops the rest of the page rather than leaking it', () => {
  const { text } = normalise('<p>Keep this</p><script>var x = 1; <p>Hidden</p>');
  assert.equal(text, 'Keep this');
});

test('the hash is stable and matches sha256 of the text', async () => {
  const { createHash } = await import('node:crypto');
  const r = normalise('<h1>Title</h1><p>Body</p>');
  assert.equal(r.text, 'Title\nBody');
  assert.equal(r.sha256, createHash('sha256').update('Title\nBody').digest('hex'));
});

test('a Yes and No table flip changes the hash', () => {
  const table = (a, b) => `<table><tr><td>Windows</td><td>${a}</td></tr><tr><td>macOS</td><td>${b}</td></tr></table>`;
  const one = normalise(table('Yes', 'No'));
  const two = normalise(table('No', 'Yes'));
  assert.notEqual(one.sha256, two.sha256);
  assert.ok(one.text.includes('Yes') && one.text.includes('No'));
  // A lone Feedback line is content too.
  assert.ok(normalise('<p>Feedback</p>').text.includes('Feedback'));
});

test('non string input is rejected', () => {
  assert.throws(() => normalise(null), TypeError);
});
