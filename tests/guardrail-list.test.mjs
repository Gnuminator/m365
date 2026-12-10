// Keeps two lists equal: the paths the merge bot refuses (`protected-paths` in .github/workflows/merge-bot.yml)
// and the guardrail paths in docs/autopilot/README.md rule 3. If they drift, a guardrail file could be merged
// by the bot, or a file could be labelled a guardrail that the bot does not protect. Run by `npm run preflight` and CI.
// This file is a guardrail path: the owner merges changes to it by hand (issue 597).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// The bullet of rule 3 that names the folders where deleting a file is refused (decision 0026).
const DELETE_BULLET = /^\s+- Deleting or renaming away /;

// Folders named in that bullet, sorted. These must equal `protected-delete-paths` in merge-bot.yml.
export function readmeDeletePaths(readme) {
  const line = readme.split('\n').find((l) => DELETE_BULLET.test(l));
  assert.ok(line, 'README rule 3 delete bullet not found');
  const head = line.split('Adding or editing')[0];
  return [...head.matchAll(/`([^`]+\/)`/g)].map((m) => m[1]).sort();
}

// Paths in the `protected-delete-paths: |` block of the merge bot caller, sorted.
export function botDeletePaths(yaml) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((l) => /^\s*protected-delete-paths:\s*\|\s*$/.test(l));
  assert.ok(start >= 0, 'protected-delete-paths block not found in merge-bot.yml');
  const indent = lines[start].match(/^\s*/)[0].length;
  const paths = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (line.match(/^\s*/)[0].length <= indent) break;
    paths.push(line.trim());
  }
  return paths.sort();
}

// Paths named in the guardrail bullets of README rule 3, sorted.
export function readmePaths(readme) {
  const lines = readme.split('\n');
  const start = lines.findIndex((l) => /^3\. Ask-first things/.test(l));
  assert.ok(start >= 0, 'README rule 3 not found');
  const paths = new Set();
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\d+[a-z]?\. /.test(line)) break; // next rule
    if (!/^\s+- /.test(line)) continue; // only the bullets of rule 3
    if (DELETE_BULLET.test(line)) continue; // the delete-protected folders are a separate list, see deletePaths
    // After this sentence come files that are explicitly NOT guardrails.
    const guard = line.split('The other playbooks')[0].replace(/\bthis file\b/g, '`docs/autopilot/README.md`');
    for (const m of guard.matchAll(/`([^`]+)`/g)) {
      const t = m[1];
      if (/[/]/.test(t) || /\.(md|sh|mjs|txt|yml|py|json)$/.test(t)) paths.add(t);
    }
  }
  return [...paths].sort();
}

// Paths in the `protected-paths: |` block of the merge bot caller, sorted.
export function botPaths(yaml) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((l) => /^\s*protected-paths:\s*\|\s*$/.test(l));
  assert.ok(start >= 0, 'protected-paths block not found in merge-bot.yml');
  const indent = lines[start].match(/^\s*/)[0].length;
  const paths = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (line.match(/^\s*/)[0].length <= indent) break;
    paths.push(line.trim());
  }
  return paths.sort();
}

// Returns the differences, empty when the lists are equal.
export function diffLists(readme, yaml) {
  const a = readmePaths(readme);
  const b = botPaths(yaml);
  const out = [];
  for (const p of a) if (!b.includes(p)) out.push(`in README rule 3 but not protected by the bot: ${p}`);
  for (const p of b) if (!a.includes(p)) out.push(`protected by the bot but not in README rule 3: ${p}`);
  return out;
}

const README = read('docs/autopilot/README.md');
const YAML = read('.github/workflows/merge-bot.yml');

test('the merge bot protected-paths list equals README rule 3', () => {
  assert.deepEqual(diffLists(README, YAML), []);
});

test('both lists are non-trivial, so an empty parse can not pass', () => {
  assert.ok(readmePaths(README).length >= 10, 'README parse found too few paths');
  assert.ok(botPaths(YAML).length >= 10, 'bot parse found too few paths');
});

test('a path removed from the bot list is caught', () => {
  const edited = YAML.replace(/^\s*scripts\/secret-scan\.mjs\n/m, '');
  assert.notEqual(edited, YAML, 'fixture edit did not apply');
  assert.deepEqual(diffLists(README, edited), ['in README rule 3 but not protected by the bot: scripts/secret-scan.mjs']);
});

test('a path added to the bot list but not to the README is caught', () => {
  const edited = YAML.replace('        scripts/autopilot/\n', '        scripts/autopilot/\n        scripts/extra-thing.sh\n');
  assert.notEqual(edited, YAML, 'fixture edit did not apply');
  assert.deepEqual(diffLists(README, edited), ['protected by the bot but not in README rule 3: scripts/extra-thing.sh']);
});

test('a path removed from the README is caught', () => {
  const edited = README.replace('`scripts/preflight.sh`', 'preflight');
  assert.notEqual(edited, README, 'fixture edit did not apply');
  assert.deepEqual(diffLists(edited, YAML), ['protected by the bot but not in README rule 3: scripts/preflight.sh']);
});

test('the delete-protected folders in the merge bot equal the README delete bullet', () => {
  assert.deepEqual(botDeletePaths(YAML), readmeDeletePaths(README));
  assert.deepEqual(readmeDeletePaths(README), ['content/tests/', 'tests/']);
});

test('removing a delete-protected folder from the bot list is caught', () => {
  const edited = YAML.replace(/^\s*content\/tests\/\n/m, '');
  assert.notEqual(edited, YAML, 'fixture edit did not apply');
  assert.notDeepEqual(botDeletePaths(edited), readmeDeletePaths(README));
});

test('the checking code is guarded by the bot: validators, floor, reviewer playbook, package.json', () => {
  const p = botPaths(YAML);
  for (const f of ['content/validate.py', 'content/validate_kb.py', 'scripts/check-decisions.mjs', 'scripts/check-test-floor.mjs', 'scripts/test-floor.json', 'tests/test-floor.test.mjs', 'package.json', 'docs/autopilot/reviewer.md']) {
    assert.ok(p.includes(f), `${f} is not in the bot's protected-paths`);
  }
});
