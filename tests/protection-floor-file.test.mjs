// Added by the live proof of decision 0026: adding a test must still be merged by the bot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the test floor file names a positive number for node and python', () => {
  const f = JSON.parse(readFileSync(new URL('../scripts/test-floor.json', import.meta.url), 'utf8'));
  assert.ok(f.node_tests_pass > 0 && f.python_tests_pass > 0);
});
