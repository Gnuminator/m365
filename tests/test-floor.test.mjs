// Tests for the test count floor (scripts/check-test-floor.mjs, decision 0026).
// This file is a guardrail path: the owner merges changes to it by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNodePass, parsePythonPass, compare } from '../scripts/check-test-floor.mjs';

const FLOOR = { node_tests_pass: 10, python_tests_pass: 5 };

test('node TAP summary is read', () => {
  assert.equal(parseNodePass('1..12\n# tests 12\n# suites 0\n# pass 11\n# fail 0\n'), 11);
  assert.equal(parseNodePass('nothing useful'), null);
});

test('python unittest summary is read only when the run is OK', () => {
  assert.equal(parsePythonPass('....\nRan 5 tests in 0.1s\n\nOK\n'), 5);
  assert.equal(parsePythonPass('Ran 1 test in 0.0s\n\nOK\n'), 1);
  assert.equal(parsePythonPass('Ran 5 tests in 0.1s\n\nFAILED (failures=1)\n'), null);
  assert.equal(parsePythonPass('garbage'), null);
});

test('counts at or above the floor pass, so adding tests is free', () => {
  assert.deepEqual(compare(FLOOR, { node_tests_pass: 10, python_tests_pass: 5 }), []);
  assert.deepEqual(compare(FLOOR, { node_tests_pass: 40, python_tests_pass: 9 }), []);
});

test('a deleted test is caught, node and python', () => {
  assert.match(compare(FLOOR, { node_tests_pass: 9, python_tests_pass: 5 })[0], /node_tests_pass: 9 passing, floor is 10/);
  assert.match(compare(FLOOR, { node_tests_pass: 10, python_tests_pass: 4 })[0], /python_tests_pass: 4 passing, floor is 5/);
});

test('an unreadable count fails instead of passing', () => {
  assert.equal(compare(FLOOR, { node_tests_pass: null, python_tests_pass: 5 }).length, 1);
  assert.equal(compare(FLOOR, { node_tests_pass: 10 }).length, 1);
});

test('a broken floor file fails instead of passing', () => {
  assert.equal(compare({}, { node_tests_pass: 10, python_tests_pass: 5 }).length, 2);
  assert.equal(compare({ node_tests_pass: 0, python_tests_pass: 0 }, { node_tests_pass: 10, python_tests_pass: 5 }).length, 2);
});

test('the real floor file has two positive whole numbers', () => {
  const f = JSON.parse(readFileSync(new URL('../scripts/test-floor.json', import.meta.url), 'utf8'));
  assert.ok(Number.isInteger(f.node_tests_pass) && f.node_tests_pass > 0);
  assert.ok(Number.isInteger(f.python_tests_pass) && f.python_tests_pass > 0);
});
