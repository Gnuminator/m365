// Regression test for the board snapshot: the control issue must be found however many items are open.
// An earlier version read only the newest 500 open items, and the control issue sat at position 474 of 536,
// so the planner would soon have stopped seeing it. Uses a fake `gh` on PATH, no network.
// This file is a guardrail path: the owner merges changes to it by hand (decision 0011).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { capDecision, readMinutesUsed, scanWindow, parseCacheBody, cacheLine, refreshDue, oldestThrough } from '../scripts/autopilot/minutes-cap.mjs';

const TICK = new URL('../scripts/autopilot/tick.mjs', import.meta.url).pathname;

// The settings file (docs/autopilot/settings.yml) is served by the fake `gh` as `contents/...`. The retired control
// issue #99 may still sit in the open list for a while, and must be ignored there (it is not work).
// Without a plan in byNumber the fake serves a plain valid work plan (#593), unless planMissing is set.
function runTick({ total, controlPosition, env = {}, byNumber = {}, controlBody, controlReadFails = false, planMissing = false, tasks = [], closedPrs = [], text = false, flaky = null }) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-gh-'));
  const issue = (n, title, labels = []) => ({ number: n, title, body: '', labels: labels.map((name) => ({ name })), assignees: [], state: 'open', updated_at: new Date().toISOString() });
  const control = issue(99, 'Autopilot control');
  control.body = controlBody ?? 'autopilot: on\nmax_workers_limit: 2\nactive_epics: 5\nstop_after: 2099-01-01T00:00:00+00:00\n';
  if (!planMissing && !byNumber[593]) byNumber = { 593: { title: 'Autopilot work plan', body: 'active_epics: 5\n' }, ...byNumber };
  // Newest first, like the real API.
  const list = [];
  // A pull request in the list would make the script fetch pulls/N, which the fake does not serve, so keep it out.
  for (let i = 1; i <= total; i++) list.push(i === controlPosition ? control : issue(100000 - i, `Task: filler ${i}`));
  for (const t of tasks) {
    const o = issue(t.n, t.title || `Task: ${t.n}`, t.labels);
    o.body = t.body ?? 'epic #5';
    list.unshift(o);
  }
  const data = join(dir, 'data.json');
  const extra = {};
  for (const [n, spec] of Object.entries(byNumber)) {
    const o = issue(Number(n), spec.title, spec.labels || []);
    if (spec.body !== undefined) o.body = spec.body;
    if (spec.pull_request) o.pull_request = {};
    if (spec.state) o.state = spec.state;
    extra[n] = o;
  }
  writeFileSync(data, JSON.stringify({ list, control, extra, controlReadFails, closedPrs, flaky }));
  const gh = join(dir, 'gh');
  writeFileSync(gh, `#!/usr/bin/env node
const { list, control, extra, controlReadFails, closedPrs, flaky } = JSON.parse(require('node:fs').readFileSync(${JSON.stringify(data)}, 'utf8'));
const path = process.argv[3].replace(/^repos\\/[^/]+\\/[^/]+\\//, '');
let m;
// flaky: { message, times }. The first calls fail with that message on stderr, then the fake behaves normally.
if (flaky) {
  const fs = require('fs');
  const counter = ${JSON.stringify(join(dir, 'calls'))};
  const n = fs.existsSync(counter) ? Number(fs.readFileSync(counter, 'utf8')) : 0;
  fs.writeFileSync(counter, String(n + 1));
  if (n < flaky.times) { console.error(flaky.message); process.exit(1); }
}
if ((m = path.match(/^issues\\?state=open&per_page=100&page=(\\d+)$/))) {
  const p = Number(m[1]);
  console.log(JSON.stringify(list.slice((p - 1) * 100, p * 100)));
} else if ((m = path.match(/^pulls\\?state=closed&sort=updated&direction=desc&per_page=100&page=(\\d+)$/))) {
  console.log(JSON.stringify(Number(m[1]) === 1 ? closedPrs : []));
} else if (path === 'contents/docs/autopilot/settings.yml?ref=main') {
  if (controlReadFails) process.exit(1);
  console.log(JSON.stringify({ encoding: 'base64', content: Buffer.from(control.body).toString('base64') }));
} else if ((m = path.match(/^issues\\/(\\d+)$/)) && extra[m[1]]) {
  console.log(JSON.stringify(extra[m[1]]));
} else {
  process.exit(1);
}
`.replace("require('node:fs')", "require('fs')"));
  chmodSync(gh, 0o755);
  const out = execFileSync('node', text ? [TICK] : [TICK, '--json'], {
    encoding: 'utf8',
    // AUTOPILOT_MINUTES_USED=0 keeps the fake gh from being asked for Actions runs; the cap tests override it.
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, AUTOPILOT_MINUTES_USED: '0', ...env },
  });
  return text ? out : JSON.parse(out);
}

test('settings are read from the settings file however many items are open', () => {
  const j = runTick({ total: 600, controlPosition: 574 });
  assert.equal(j.control.source, 'docs/autopilot/settings.yml');
  assert.equal(j.control.effectiveOn, true);
  assert.equal(j.control.maxWorkers, 2);
});

test('the retired control issue in the open list is not treated as work', () => {
  const j = runTick({ total: 536, controlPosition: 474 });
  assert.equal(j.control.effectiveOn, true);
  assert.ok(!j.ready.some((r) => r.n === 99));
});

// The pause switch: labels on the work plan issue (593). Only max_workers_limit in the settings file raises the ceiling.
const stopped = { 593: { title: 'Autopilot work plan', body: 'active_epics: 5\n', labels: ['autopilot-stop'] } };
const workers = (...n) => ({ 593: { title: 'Autopilot work plan', body: 'active_epics: 5\n', labels: n.map((x) => `workers:${x}`) } });

test('the label autopilot-stop on the work plan turns everything off', () => {
  const j = runTick({ total: 20, controlPosition: 5, byNumber: stopped });
  assert.equal(j.control.effectiveOn, false);
  assert.ok(j.control.problems.some((p) => /autopilot-stop/.test(p)));
  assert.equal(j.slotsFree, 0);
});

test('a workers:N label lowers max_workers and can pause with workers:0', () => {
  assert.equal(runTick({ total: 20, controlPosition: 5, byNumber: workers(1) }).control.maxWorkers, 1);
  const paused = runTick({ total: 20, controlPosition: 5, byNumber: workers(0) });
  assert.equal(paused.control.maxWorkers, 0);
  assert.equal(paused.slotsFree, 0);
  assert.equal(paused.control.effectiveOn, true); // reviews and the planner's housekeeping still run
});

test('a workers:N label can never raise max_workers above max_workers_limit', () => {
  assert.equal(runTick({ total: 20, controlPosition: 5, byNumber: workers(9) }).control.maxWorkers, 2);
});

test('with several workers labels the lowest one wins', () => {
  assert.equal(runTick({ total: 20, controlPosition: 5, byNumber: workers(3, 1, 2) }).control.maxWorkers, 1);
});

test('without a workers label the limit applies', () => {
  assert.equal(runTick({ total: 20, controlPosition: 5 }).control.maxWorkers, 2);
});

test('the old max_workers line in the settings file is ignored, the limit is what counts', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlBody: 'autopilot: on\nmax_workers: 9\nstop_after: 2099-01-01T00:00:00+00:00\n' });
  assert.equal(j.control.maxWorkers, 0);
  assert.ok(j.control.problems.some((p) => /max_workers_limit/.test(p)));
});

// Work selection: the planner owns the work plan issue (593), the settings file keeps the safety lines and hard rules.
const epic = (title, labels = []) => ({ title: `Epic: ${title}`, labels });
const plan = (body, extra = {}) => ({ 593: { title: 'Autopilot work plan', body }, ...extra });

test('the plan picks the epics, and the rules reject the unsafe ones', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    byNumber: plan('active_epics: 158, 161, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19\nactive_areas: 9\n', {
      10: epic('Good one'),
      11: epic('Needs the owner', ['needs-owner']),
      12: epic('Held', ['hold']),
      13: epic('Rooms', ['area:rooms']),
      14: { title: 'Task: not an epic' },
      15: epic('Fine 2'),
      16: epic('Fine 3'),
      17: epic('Fine 4'),
      18: epic('Fine 5'),
      19: epic('Fine 6'),
    }),
  });
  assert.deepEqual(j.activeEpics, [10, 15, 16, 17, 18, 19]);
  const why = Object.fromEntries(j.workPlan.rejectedEpics.map((r) => [r.n, r.why]));
  assert.match(why[158], /never list/);
  assert.match(why[161], /never list/);
  assert.match(why[11], /needs-owner/);
  assert.match(why[12], /hold/);
  assert.match(why[13], /area:rooms/);
  assert.match(why[14], /not an open Epic/);
});

test('the plan can not exceed max_active_epics or the active_areas cap', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    controlBody: 'autopilot: on\nmax_workers_limit: 2\nactive_areas: 3\nmax_active_epics: 2\nstop_after: 2099-01-01T00:00:00+00:00\n',
    byNumber: plan('active_epics: 10, 11, 12\nactive_areas: 8\n', { 10: epic('A'), 11: epic('B'), 12: epic('C') }),
  });
  assert.deepEqual(j.activeEpics, [10, 11]);
  assert.match(j.workPlan.rejectedEpics[0].why, /max_active_epics/);
  assert.equal(j.workPlan.activeAreas, 3);
});

test('an unreadable work plan falls back to the settings file epics, but the unknown stop switch fails closed', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    planMissing: true,
    controlBody: 'autopilot: on\nmax_workers_limit: 2\nactive_epics: 10\nstop_after: 2099-01-01T00:00:00+00:00\n',
    byNumber: { 10: epic('Fallback') },
  });
  assert.deepEqual(j.activeEpics, [10]);
  assert.equal(j.workPlan.issue, null);
  assert.ok(j.control.problems.some((p) => /work plan/.test(p)));
  assert.ok(j.control.problems.some((p) => /pause labels/.test(p)));
  assert.equal(j.control.effectiveOn, false);
});

test('a work plan number that is a pull request fails closed', () => {
  const j = runTick({ total: 20, controlPosition: 5, byNumber: { 593: { title: 'Autopilot work plan', body: 'active_epics: 5\n', pull_request: true } } });
  assert.equal(j.control.effectiveOn, false);
});

test('a work plan with no active_epics line falls back to the settings file and says so', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    controlBody: 'autopilot: on\nmax_workers_limit: 2\nactive_epics: 10\nstop_after: 2099-01-01T00:00:00+00:00\n',
    byNumber: plan('nothing useful here\n', { 10: epic('Fallback') }),
  });
  assert.deepEqual(j.activeEpics, [10]);
  assert.equal(j.workPlan.issue, null);
  assert.ok(j.control.problems.some((p) => /no active_epics line/.test(p)));
});

test('plan picks that are a pull request or a closed issue are rejected', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    byNumber: plan('active_epics: 10, 11, 12\n', {
      10: { ...epic('A pull request'), pull_request: true },
      11: { ...epic('Closed'), state: 'closed' },
      12: epic('Fine'),
    }),
  });
  assert.deepEqual(j.activeEpics, [12]);
  const why = Object.fromEntries(j.workPlan.rejectedEpics.map((r) => [r.n, r.why]));
  assert.match(why[10], /not an open Epic/);
  assert.match(why[11], /not an open Epic/);
});

test('a garbled max_active_epics is reported and the default 6 is used', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    controlBody: 'autopilot: on\nmax_active_epics: lots\nstop_after: 2099-01-01T00:00:00+00:00\n',
    byNumber: plan('active_epics: 10\n', { 10: epic('A') }),
  });
  assert.ok(j.control.problems.some((p) => /max_active_epics/.test(p)));
  assert.equal(j.workPlan.maxActiveEpics, 6);
});

test('the plan can not turn the autopilot on: the settings file off stays off', () => {
  const j = runTick({
    total: 20,
    controlPosition: 5,
    controlBody: 'autopilot: off\nactive_epics: 10\n',
    byNumber: plan('active_epics: 10\n', { 10: epic('A') }),
  });
  assert.equal(j.control.effectiveOn, false);
});

// Control failures all fail closed (review of PR 591, issue 592).
test('a settings file that can not be read fails closed', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlReadFails: true });
  assert.equal(j.control.effectiveOn, false);
  assert.ok(j.control.problems.some((p) => /could not be read/.test(p)));
});

test('a settings file with autopilot not on, or a bad stop_after, fails closed', () => {
  assert.equal(runTick({ total: 20, controlPosition: 5, controlBody: 'autopilot: maybe\nmax_workers_limit: 2\n' }).control.effectiveOn, false);
  const j = runTick({ total: 20, controlPosition: 5, controlBody: 'autopilot: on\nmax_workers_limit: 2\nstop_after: soon\n' });
  assert.equal(j.control.effectiveOn, false);
});

test('a stop_after in the past turns everything off', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlBody: 'autopilot: on\nmax_workers_limit: 2\nstop_after: 2020-01-01T00:00:00+00:00\n' });
  assert.equal(j.control.effectiveOn, false);
  assert.equal(j.control.stopAfterPassed, true);
});

test('a ready task labelled hold, needs-owner or blocked is never eligible', () => {
  const R = 'status:ready';
  const j = runTick({
    total: 20,
    controlPosition: 10,
    byNumber: { 5: { title: 'Epic: test epic' } },
    tasks: [
      { n: 901, labels: [R] },
      { n: 902, labels: [R, 'hold'] },
      { n: 903, labels: [R, 'needs-owner'] },
      { n: 904, labels: [R, 'blocked'] },
    ],
  });
  assert.deepEqual(j.ready.map((r) => r.n), [901]);
});

test('reaching the 5000 open item limit fails closed', () => {
  const j = runTick({ total: 5100, controlPosition: 5 });
  assert.equal(j.control.effectiveOn, false);
  assert.ok(j.control.problems.some((p) => /incomplete, treating as OFF/.test(p)));
});

// Idle lanes (4 Dec 2026): stalled areas give the slot back, needs-pc tasks are not eligible, merged tasks are listed.
const ON = 'autopilot: on\nmax_workers_limit: 4\nactive_areas: 4\nstop_after: 2099-01-01T00:00:00+00:00\n';
const EPIC = { 5: { title: 'Epic: test epic' } };
const area = (n, status, extra = []) => ({ n, title: `Area: A${n}`, labels: [`status:${status}`, ...extra], body: 'epic #5' });
const task = (n, status, areaNo, extra = []) => ({ n, labels: [`status:${status}`, ...extra], body: `Part of #${areaNo}, epic #5` });

test('a task labelled needs-pc is never eligible for a cloud worker and is listed apart', () => {
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [task(901, 'ready', 10), task(902, 'ready', 10, ['needs-pc'])] });
  assert.deepEqual(j.ready.map((r) => r.n), [901]);
  assert.deepEqual(j.needsPc.map((r) => r.n), [902]);
});

test('an area whose tasks are all in review, blocked, needs-pc or waiting is stalled and frees its slot', () => {
  const j = runTick({
    total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC,
    tasks: [
      area(10, 'in-progress'), area(11, 'in-progress'), area(12, 'backlog'),
      task(901, 'in-review', 10), task(902, 'ready', 11, ['needs-pc']), task(903, 'backlog', 11, ['blocked']),
      task(904, 'backlog', 12),
    ],
  });
  assert.deepEqual(j.areaPlan.stalled.sort(), [10, 11]);
  assert.deepEqual(j.areaPlan.busy, []);
  assert.equal(j.areaPlan.newAreasAllowed, 2, 'at most 2 new areas per tick even with 4 free slots');
  assert.deepEqual(j.areaPlan.candidates.map((c) => c.n), [12]);
});

test('busy areas use their slots, and the cap of 4 busy areas holds', () => {
  const tasks = [];
  for (let a = 10; a < 14; a++) tasks.push(area(a, 'in-progress'), task(900 + a, 'ready', a));
  tasks.push(area(20, 'backlog'), task(950, 'backlog', 20));
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks });
  assert.equal(j.areaPlan.busy.length, 4);
  assert.equal(j.areaPlan.newAreasAllowed, 0);
});

test('open areas never exceed 8 in total, stalled ones included', () => {
  const tasks = [];
  for (let a = 10; a < 18; a++) tasks.push(area(a, 'in-progress'), task(900 + a, 'in-review', a));
  tasks.push(area(30, 'backlog'), task(960, 'backlog', 30));
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks });
  assert.equal(j.areaPlan.stalled.length, 8);
  assert.equal(j.areaPlan.newAreasAllowed, 0);
});

test('an area with no open task left is listed as done', () => {
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [area(10, 'in-progress')] });
  assert.deepEqual(j.areaPlan.done, [10]);
});

test('an area with a veto label or no startable task is not offered as a candidate', () => {
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [area(12, 'backlog', ['needs-owner']), task(904, 'backlog', 12), area(13, 'backlog'), task(905, 'backlog', 13, ['blocked'])] });
  assert.deepEqual(j.areaPlan.candidates, []);
});

test('merged "Closes #N" tasks that are still open are listed, but only an exact Closes line counts', () => {
  const j = runTick({
    total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC,
    tasks: [task(901, 'in-review', 10), task(902, 'in-review', 10), task(903, 'in-review', 10), task(904, 'in-review', 10)],
    closedPrs: [
      { number: 1, merged_at: '2026-12-04T01:00:00Z', body: 'Intro\n\nCloses #901\n' },
      { number: 2, merged_at: '2026-12-04T01:00:00Z', body: 'Closes #902 is NOT done, see below' },
      { number: 3, merged_at: '2026-12-04T01:00:00Z', body: 'Refs #903 (stays open)' },
      { number: 4, merged_at: null, body: 'Closes #904' },
    ],
  });
  assert.deepEqual(j.mergedButOpen.map((m) => [m.n, m.pr]), [[901, 1]]);
});

test('Closes lines with a trailing period, a list dash or a bracket note count, a sentence does not', () => {
  const j = runTick({
    total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC,
    tasks: [task(911, 'in-review', 10), task(912, 'in-review', 10), task(913, 'in-review', 10), task(914, 'in-review', 10)],
    closedPrs: [
      { number: 1, merged_at: '2026-12-04T01:00:00Z', body: 'Closes #911.' },
      { number: 2, merged_at: '2026-12-04T01:00:00Z', body: 'Closes #912. Decision record: x' },
      { number: 3, merged_at: '2026-12-04T01:00:00Z', body: '- Closes #913 (split from #7).' },
      { number: 4, merged_at: '2026-12-04T01:00:00Z', body: 'Closes #914 is NOT done\nCloses #915, but only after #6 lands\nCloses #916: not yet' },
    ],
  });
  assert.deepEqual(j.mergedButOpen.map((m) => m.n).sort(), [911, 912, 913]);
});

test('a size:L task does not make an area busy, and "Not part of" or the epic form do not link a task to an area', () => {
  const j = runTick({
    total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC,
    tasks: [
      area(10, 'in-progress'), task(901, 'ready', 10, ['size:L']),
      area(11, 'in-progress'), { n: 902, labels: ['status:ready'], body: 'Not part of #11, epic #5' },
    ],
  });
  assert.deepEqual(j.areaPlan.stalled, [10]);
  assert.deepEqual(j.areaPlan.done, [11]);
});

test('the idle check says IDLE when slots are free and nothing is eligible, even with one task running', () => {
  const j = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [task(901, 'in-progress', 10, ['size:M'])] });
  assert.equal(j.idleCheck.idle, true);
});

test('the idle check says IDLE only when nothing is eligible or running and slots are free', () => {
  const idle = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [task(901, 'in-review', 10)] });
  assert.equal(idle.idleCheck.idle, true);
  const busy = runTick({ total: 3, controlPosition: 2, controlBody: ON, byNumber: EPIC, tasks: [task(901, 'ready', 10)] });
  assert.equal(busy.idleCheck.idle, false);
});

// TEMPORARY Actions minutes cap (decision 0025). Remove these tests with the cap when the repos are public.
const capBody = (extra = '') => `autopilot: on\nmax_workers_limit: 2\nactive_epics: 5\nstop_after: 2099-01-01T00:00:00+00:00\nactions_minutes_plan: 2000\nactions_minutes_cap_percent: 80\n${extra}`;
const readyTask = [{ n: 7, title: 'Task: x', labels: ['status:ready'], body: 'epic #5' }];

test('minutes cap: below 80 percent work starts as usual and the line is shown', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlBody: capBody(), tasks: readyTask, env: { AUTOPILOT_MINUTES_USED: '1599' } });
  assert.equal(j.minutesCap.reached, false);
  assert.equal(j.minutesCap.percent, 80 - 0.1);
  assert.equal(j.slotsFree, 2);
  assert.match(j.minutesCap.line, /1599 of 2000/);
});

test('minutes cap: at 80 percent no worker slot is free and no new area may open, the autopilot stays on', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlBody: capBody(), tasks: readyTask, env: { AUTOPILOT_MINUTES_USED: '1600' } });
  assert.equal(j.minutesCap.reached, true);
  assert.equal(j.control.effectiveOn, true); // reviews and housekeeping keep running
  assert.equal(j.slotsFree, 0);
  assert.equal(j.areaPlan.newAreasAllowed, 0);
  assert.equal(j.idleCheck.idle, false);
  assert.match(j.minutesCap.line, /REACHED/);
  assert.match(j.minutesCap.line, /TEMPORARY/);
});

test('minutes cap: an unreadable number fails closed', () => {
  const j = runTick({ total: 20, controlPosition: 5, controlBody: capBody(), tasks: readyTask, env: { AUTOPILOT_MINUTES_USED: 'lots' } });
  assert.equal(j.minutesCap.known, false);
  assert.equal(j.slotsFree, 0);
  assert.ok(j.control.problems.some((p) => /AUTOPILOT_MINUTES_USED/.test(p)));
});

test('minutes cap: one cap line alone, or a bad value, fails closed', () => {
  const half = runTick({ total: 20, controlPosition: 5, controlBody: 'autopilot: on\nmax_workers_limit: 2\nactive_epics: 5\nstop_after: 2099-01-01T00:00:00+00:00\nactions_minutes_cap_percent: 80\n', tasks: readyTask });
  assert.equal(half.slotsFree, 0);
  assert.ok(half.control.problems.some((p) => /minutes cap/.test(p)));
  const bad = runTick({ total: 20, controlPosition: 5, controlBody: capBody().replace('percent: 80', 'percent: 150'), tasks: readyTask });
  assert.equal(bad.slotsFree, 0);
});

test('minutes cap: without the two settings lines there is no cap', () => {
  const j = runTick({ total: 20, controlPosition: 5, tasks: readyTask, env: { AUTOPILOT_MINUTES_USED: '5000' } });
  assert.equal(j.minutesCap, null);
  assert.equal(j.slotsFree, 2);
});

test('minutes cap: the text output the planner reads shows the minutes line and REACHED', () => {
  const out = runTick({ total: 20, controlPosition: 5, controlBody: capBody(), text: true, env: { AUTOPILOT_MINUTES_USED: '1700' } });
  assert.match(out, /^Actions minutes: 1700 of 2000 this month \(85 percent\), cap 80 percent: REACHED/m);
  const ok = runTick({ total: 20, controlPosition: 5, controlBody: capBody(), text: true, env: { AUTOPILOT_MINUTES_USED: '100' } });
  assert.match(ok, /^Actions minutes: 100 of 2000 .*: ok\./m);
});

test('minutes cap: a garbage cache issue does not crash the tick, the count is then unknown and fails closed', () => {
  const j = runTick({
    total: 20, controlPosition: 5, controlBody: capBody(), env: { AUTOPILOT_MINUTES_USED: '' },
    byNumber: { 745: { title: 'Actions minutes cache', body: 'Minutes cache: {"month":"2026-12","repos":{"x":null,"y":{"minutes":-5,"through":"nonsense"}}}' } },
  });
  assert.equal(j.minutesCap.reached, true);
  assert.equal(j.slotsFree, 0);
});

test('minutes cap: a cutoff with milliseconds loses no run and the next window starts where the last ended', async () => {
  const now = Date.parse('2026-12-05T12:00:00.600Z');
  const seen = [];
  const scan = async (repo, from, to) => { seen.push([from, to]); return 1; };
  const first = await readMinutesUsed(['a'], { env: {}, now, scan });
  assert.equal(seen[0][1] % 1000, 0);
  const next = await readMinutesUsed(['a'], { env: {}, now: now + 3600000, cache: first.cache, scan });
  assert.equal(seen[1][0], seen[0][1]); // no gap, no overlap
  assert.equal(next.used, 2);
});

test('minutes cap: a run created in the cutoff second is counted exactly once across two windows', async () => {
  const runAt = Date.parse('2026-12-05T11:30:00Z'); // the cutoff second for now 12:00:00.600
  const api = async (path, key) => {
    if (key === 'workflow_runs') {
      const [, a, b] = path.match(/created=([^.]+)\.\.([^&]+)/);
      return runAt >= Date.parse(a) && runAt <= Date.parse(b) ? [{ id: 1, created_at: '2026-12-05T11:30:00Z' }] : [];
    }
    return [{ started_at: '2026-12-05T11:30:00Z', completed_at: '2026-12-05T11:31:00Z' }];
  };
  const scan = (repo, from, to) => scanWindow(repo, from, to, api);
  const now = Date.parse('2026-12-05T12:00:00.600Z');
  const first = await readMinutesUsed(['a'], { env: {}, now, scan });
  const second = await readMinutesUsed(['a'], { env: {}, now: now + 3600000, cache: first.cache, scan });
  assert.equal(second.used, 1);
});

test('minutes cap: a cache entry with negative minutes is ignored', async () => {
  const r = await readMinutesUsed(['a'], { env: {}, now: Date.parse('2026-12-05T12:00:00Z'), cache: { month: '2026-12', repos: { a: { minutes: -50, through: '2026-12-05T10:00:00.000Z' } } }, scan: async () => 4 });
  assert.equal(r.used, 4);
});

// Unit tests of scripts/autopilot/minutes-cap.mjs (TEMPORARY, decision 0025). They live in this file so the guardrail list protects them.
test('the cap triggers at exactly 80 percent and not one minute before', () => {
  assert.equal(capDecision({ used: 1599, plan: 2000, capPercent: 80 }).reached, false);
  assert.equal(capDecision({ used: 1600, plan: 2000, capPercent: 80 }).reached, true);
  assert.equal(capDecision({ used: 2500, plan: 2000, capPercent: 80 }).reached, true);
});

test('an unknown number counts as reached', () => {
  const d = capDecision({ used: null, plan: 2000, capPercent: 80 });
  assert.equal(d.reached, true);
  assert.equal(d.known, false);
});

const NOW = Date.parse('2026-12-05T12:00:00Z');
const T = (iso) => Date.parse(iso);

test('no cache: the whole month is scanned up to 30 minutes ago, repos add up, a later unreadable repo only warns', async () => {
  const calls = [];
  const scan = async (repo, from, to) => {
    calls.push([repo, new Date(from).toISOString(), new Date(to).toISOString()]);
    if (repo === 'b') throw new Error('no access');
    return repo === 'a' ? 900 : 300;
  };
  const r = await readMinutesUsed(['a', 'c'], { env: {}, now: NOW, scan });
  assert.equal(r.used, 1200);
  assert.deepEqual(calls[0], ['a', '2026-12-01T00:00:00.000Z', '2026-12-05T11:30:00.000Z']);
  assert.equal(r.cache.repos.a.through, '2026-12-05T11:30:00.000Z');
  const w = await readMinutesUsed(['a', 'b'], { env: {}, now: NOW, scan });
  assert.equal(w.used, 900);
  assert.equal(w.warnings.length, 1);
});

test('with a cache only the runs since the cache are scanned and added', async () => {
  const cache = { month: '2026-12', repos: { a: { minutes: 1000, through: '2026-12-05T10:00:00.000Z' }, c: { minutes: 50, through: '2026-12-05T10:00:00.000Z' } } };
  const calls = [];
  const scan = async (repo, from, to) => {
    calls.push([repo, new Date(from).toISOString(), new Date(to).toISOString()]);
    return 7;
  };
  const r = await readMinutesUsed(['a', 'c'], { env: {}, now: NOW, cache, scan });
  assert.equal(r.used, 1000 + 7 + 50 + 7);
  assert.deepEqual(calls[0], ['a', '2026-12-05T10:00:00.000Z', '2026-12-05T11:30:00.000Z']);
  assert.equal(r.cache.repos.a.minutes, 1007);
});

test('a cache from last month, or with a through date in the future, is ignored', async () => {
  const scan = async () => 5;
  const old = await readMinutesUsed(['a'], { env: {}, now: NOW, cache: { month: '2026-11', repos: { a: { minutes: 9999, through: '2026-11-30T00:00:00.000Z' } } }, scan });
  assert.equal(old.used, 5);
  const future = await readMinutesUsed(['a'], { env: {}, now: NOW, cache: { month: '2026-12', repos: { a: { minutes: 9999, through: '2026-12-09T00:00:00.000Z' } } }, scan });
  assert.equal(future.used, 5);
});

test('the first repo unreadable gives unknown', async () => {
  const r = await readMinutesUsed(['b', 'a'], { env: {}, now: NOW, scan: async (repo) => { if (repo === 'b') throw new Error('x'); return 1; } });
  assert.equal(r.used, null);
});

test('scanWindow lists runs once and adds each job rounded up, runs outside the window do not count', async () => {
  const paths = [];
  const api = async (path, key) => {
    paths.push(path);
    if (key === 'workflow_runs') return [{ id: 1, created_at: '2026-12-05T10:05:00Z' }, { id: 2, created_at: '2026-12-05T10:06:00Z' }, { id: 3, created_at: '2026-12-05T09:00:00Z' }];
    return [{ started_at: '2026-12-05T10:05:00Z', completed_at: '2026-12-05T10:05:25Z' }, { started_at: '2026-12-05T10:05:00Z', completed_at: '2026-12-05T10:07:01Z' }];
  };
  const m = await scanWindow('r', T('2026-12-05T10:00:00Z'), T('2026-12-05T11:00:00Z'), api);
  assert.equal(m, 2 * (1 + 3));
  assert.equal(paths.length, 3); // one list call, two job calls
});

test('the cache line round trips through the issue body', () => {
  const c = { month: '2026-12', repos: { a: { minutes: 3, through: '2026-12-05T10:00:00.000Z' } } };
  assert.deepEqual(parseCacheBody(`${cacheLine(c)}\n\nsome text`), c);
  assert.equal(parseCacheBody('Minutes cache: {}'.replace('{}', '{bad')), null);
  assert.equal(parseCacheBody('nothing'), null);
});

test('the real settings file carries no cap lines (decision 0025: the cap was removed here, this repo is public)', () => {
  const s = readFileSync(new URL('../docs/autopilot/settings.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /^actions_minutes_plan:/m);
  assert.doesNotMatch(s, /^actions_minutes_cap_percent:/m);
});

test('minutes cap: the cache is written back only when due: none yet, 30 minutes ahead, and no warnings', () => {
  const at = (iso) => ({ month: '2026-12', repos: { a: { minutes: 1, through: iso } } });
  assert.equal(refreshDue(null, at('2026-12-05T10:00:00.000Z'), []), true);
  assert.equal(refreshDue(at('2026-12-05T10:00:00.000Z'), at('2026-12-05T10:29:59.000Z'), []), false);
  assert.equal(refreshDue(at('2026-12-05T10:00:00.000Z'), at('2026-12-05T10:30:00.000Z'), []), true);
  assert.equal(refreshDue(at('2026-12-05T10:00:00.000Z'), at('2026-12-05T12:00:00.000Z'), ['repo b could not be read']), false);
  assert.equal(refreshDue(null, null, []), false);
  assert.equal(oldestThrough({ repos: { x: null, y: { through: '2026-12-05T10:00:00.000Z' } } }), 0);
});

test('minutes cap: a window that hits the 1000 run limit is split and every run is counted once', async () => {
  const from = Date.parse('2026-12-05T10:00:00Z');
  const to = Date.parse('2026-12-05T11:00:00Z');
  const all = Array.from({ length: 1500 }, (_, i) => ({ id: i + 1, created_at: new Date(from + i * 2000).toISOString().slice(0, 19) + 'Z' }));
  const api = async (path, key) => {
    if (key === 'workflow_runs') {
      const [, a, b] = path.match(/created=([^.]+)\.\.([^&]+)/);
      const hit = all.filter((r) => Date.parse(r.created_at) >= Date.parse(a) && Date.parse(r.created_at) <= Date.parse(b));
      return hit.slice(0, 1000); // GitHub never returns more than 1000
    }
    return [{ started_at: '2026-12-05T10:00:00Z', completed_at: '2026-12-05T10:00:10Z' }]; // 1 minute per run
  };
  assert.equal(await scanWindow('r', from, to, api), 1500);
});

// Board hygiene (foundation fix 2): lint and stuck counts come with every snapshot.
const hygieneBody = '## Part of\n\nepic #5\n\n## Depends on\n\nnone\n';
const hygieneTasks = [
  { n: 9001, title: 'Task: blocked for nothing', labels: ['status:ready', 'area:process', 'blocked'], body: hygieneBody },
  { n: 9002, title: 'Task: clean', labels: ['status:ready', 'area:process'], body: hygieneBody },
];

test('the snapshot counts board lint problems', () => {
  const j = runTick({ total: 5, controlPosition: 3, tasks: hygieneTasks });
  assert.ok(j.boardHygiene.lintNumbers.some((x) => x.n === 9001 && x.rule === 'blocked-flag'));
  assert.ok(!j.boardHygiene.lintNumbers.some((x) => x.n === 9002));
  assert.equal(j.boardHygiene.lintByRule['blocked-flag'], 1);
  assert.equal(typeof j.boardHygiene.staleClaims, 'number');
  assert.equal(typeof j.boardHygiene.mergedButOpen, 'number');
});

test('the text snapshot prints the Board hygiene line with the counts', () => {
  const out = runTick({ total: 5, controlPosition: 3, tasks: hygieneTasks, text: true });
  const line = out.split('\n').find((l) => l.startsWith('Board hygiene:'));
  assert.ok(line, 'Board hygiene line is missing');
  assert.match(line, /blocked-flag 1/);
  assert.match(line, /WARNING/);
});

// Retry on a transient gh failure (audit finding 17). AUTOPILOT_RETRY_MS=0 keeps the test fast.
test('one transient 502 does not end the snapshot', () => {
  const j = runTick({ total: 5, controlPosition: 3, env: { AUTOPILOT_RETRY_MS: '0' }, flaky: { message: 'gh: Bad Gateway (HTTP 502)', times: 1 } });
  assert.equal(j.control.maxWorkers, 2);
});

test('two transient failures in a row are still retried', () => {
  const j = runTick({ total: 5, controlPosition: 3, env: { AUTOPILOT_RETRY_MS: '0' }, flaky: { message: 'gh: HTTP 503', times: 2 } });
  assert.equal(j.control.maxWorkers, 2);
});

test('a failure that never clears still ends the snapshot loudly', () => {
  assert.throws(() => runTick({ total: 5, controlPosition: 3, env: { AUTOPILOT_RETRY_MS: '0' }, flaky: { message: 'gh: HTTP 502', times: 99 } }));
});

test('a client error is not retried', () => {
  // times: 1 with a 404: if it were retried the second call would succeed and the snapshot would not throw.
  assert.throws(() => runTick({ total: 5, controlPosition: 3, env: { AUTOPILOT_RETRY_MS: '0' }, flaky: { message: 'gh: Not Found (HTTP 404)', times: 1 } }));
});
