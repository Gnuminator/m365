import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateRoom } from '../js/engine.js';

const ok = { id: 'r', title: 'R', puzzles: [{ id: 'p1', type: 'choice' }] };

test('accepts a minimal valid room', () => {
  assert.deepEqual(validateRoom(ok), []);
});

test('rejects a room with no id, title or puzzles', () => {
  assert.ok(validateRoom({}).length >= 2);
});

test('rejects duplicate puzzle ids', () => {
  const room = { ...ok, puzzles: [{ id: 'a', type: 'choice' }, { id: 'a', type: 'choice' }] };
  assert.ok(validateRoom(room).some((e) => e.includes('duplicated')));
});

test('rejects an unknown puzzle type', () => {
  const room = { ...ok, puzzles: [{ id: 'a', type: 'nope' }] };
  assert.ok(validateRoom(room).some((e) => e.includes('unknown type')));
});

test('every shipped room passes the engine check', () => {
  const dir = new URL('../content/rooms/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json');
  assert.ok(files.length > 0);
  for (const f of files) {
    const room = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    assert.deepEqual(validateRoom(room), [], f);
  }
});
