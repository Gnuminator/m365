#!/usr/bin/env node
// Test count floor (decision 0026). Runs the node and python test suites and fails when fewer tests pass than
// the floor in scripts/test-floor.json. This is what stops a PR from deleting tests, or from emptying a test
// file, and still going green. Adding tests is free: the count only has to stay at or above the floor.
//
// The floor and this script are guardrail paths: only the owner merges changes to them. Raise the floor in a
// guardrail PR after tests were added; lowering it is a decision, not a side effect.
//
// Limit, said plainly: the floor counts passing tests, it does not read them. A test can still be weakened
// (an assertion loosened) or swapped for a trivial one without the count moving. Independent review is the
// defence for that, and the validators themselves are guardrail paths.
//
// Usage: node scripts/check-test-floor.mjs [--print]   (--print shows the current counts and exits 0)
// Needs node and python3. No packages.

import { readFileSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// "# pass 302" from the TAP summary of `node --test`. Returns null when the line is missing.
export function parseNodePass(tap) {
  const m = String(tap).match(/^# pass (\d+)\s*$/m);
  return m ? Number(m[1]) : null;
}

// "Ran 90 tests in 1.971s" and a final "OK" from python unittest (stderr). Failed or skipped runs return null,
// so the count is only of tests that really passed.
export function parsePythonPass(out) {
  const text = String(out);
  const ran = text.match(/^Ran (\d+) tests? in /m);
  if (!ran) return null;
  if (!/^OK\s*$/m.test(text)) return null;
  return Number(ran[1]);
}

// Returns a list of problems, empty when every count is at or above its floor.
export function compare(floor, counts) {
  const problems = [];
  for (const key of ['node_tests_pass', 'python_tests_pass']) {
    if (!Number.isInteger(floor[key]) || floor[key] < 1) {
      problems.push(`${key}: the floor file has no valid number`);
      continue;
    }
    if (counts[key] === null || counts[key] === undefined) {
      problems.push(`${key}: could not read the test count, so the floor can not be checked`);
    } else if (counts[key] < floor[key]) {
      problems.push(`${key}: ${counts[key]} passing, floor is ${floor[key]}. ${floor[key] - counts[key]} test(s) are missing. Deleting tests needs the owner (decision 0026).`);
    }
  }
  return problems;
}

function findNodeTests(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...findNodeTests(p));
    else if (name.endsWith('.test.mjs')) out.push(p);
  }
  return out;
}

function countNode() {
  const files = findNodeTests(join(root, 'tests'));
  if (files.length === 0) return null;
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return null; // a failing suite is not a count
  return parseNodePass(r.stdout);
}

// The python count comes from a small driver that writes its result to a private temp file, not from text
// that a test could print itself. `-I` keeps the current folder and PYTHONPATH out of the import path, so a
// stray `unittest.py` or `json.py` in the repo root can not replace the standard library.
const DRIVER = [
  'import sys, json, os, unittest',
  'out = sys.argv[1]',
  'suite = unittest.defaultTestLoader.discover("content/tests")',
  'r = unittest.TextTestRunner(stream=open(os.devnull, "w"), verbosity=0).run(suite)',
  'bad = len(r.failures) + len(r.errors) + len(r.skipped) + len(r.expectedFailures) + len(r.unexpectedSuccesses)',
  'json.dump({"ok": r.wasSuccessful(), "passed": r.testsRun - bad}, open(out, "w"))',
].join('\n');

function countPython() {
  const dir = mkdtempSync(join(tmpdir(), 'floor-'));
  const out = join(dir, `${randomBytes(12).toString('hex')}.json`);
  try {
    const r = spawnSync('python3', ['-I', '-c', DRIVER, out], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) return null;
    const res = JSON.parse(readFileSync(out, 'utf8'));
    return res.ok ? res.passed : null;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const counts = { node_tests_pass: countNode(), python_tests_pass: countPython() };
  if (process.argv.includes('--print')) {
    console.log(JSON.stringify(counts));
    process.exit(0);
  }
  let floor;
  try {
    floor = JSON.parse(readFileSync(join(root, 'scripts', 'test-floor.json'), 'utf8'));
  } catch (e) {
    console.error(`Test floor file scripts/test-floor.json could not be read: ${e.message}`);
    process.exit(1);
  }
  const problems = compare(floor, counts);
  if (problems.length) {
    for (const p of problems) console.error(`FAIL ${p}`);
    process.exit(1);
  }
  console.log(`test floor ok: node ${counts.node_tests_pass} (floor ${floor.node_tests_pass}), python ${counts.python_tests_pass} (floor ${floor.python_tests_pass})`);
}
