#!/usr/bin/env node
// Foundations check: one PASS or FAIL line per foundation claim. Read only. Decision 0024 ("done means proof").
//
// Usage:
//   node scripts/autopilot/foundations-check/run.mjs [--only id,id] [--merged N] [--json]
//   node scripts/autopilot/foundations-check/run.mjs --go-public --strings-file PATH [--repo owner/name] [--no-issues]
// Exit code 0 only when every line is PASS. Needs the gh CLI signed in (or GH_TOKEN) and git.
//
// Rules this script follows:
// - A claim PASSES only on evidence. A claim that cannot read its evidence, or that looked at nothing, FAILS.
// - A claim for a fix that is not built yet FAILS. That is correct: it is what "not done" looks like.
// - Nothing is written to GitHub or to the repo. The go-public scan clones into a temp folder and deletes it.
// This folder is a guardrail path (scripts/autopilot/): the owner merges changes to it by hand.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeGhApi, protectedPathsFrom, fail } from './lib.mjs';
import { CLAIMS, NOT_COVERED } from './claims.mjs';
import { findPins, checkPin } from '../../check-workflow-pins.mjs';
import { findStuck, collect as collectStuck } from '../../board/stuck.mjs';
import { lintIssues } from '../../board/lint.mjs';
import { collect as collectMinutes, summarise } from '../../board/actions-minutes.mjs';
import { readMinutesUsed, parseCacheBody } from '../minutes-cap.mjs';

const HUB = 'Gnuminator/m365';
const WS = 'Gnuminator/claude-workspace';

export function buildContext({ root, api, now = Date.now(), mergedLimit = 60, repos = [HUB, WS] } = {}) {
  const ctx = { root, api, now, mergedLimit, repos, findPins, checkPin: (pin) => checkPin(pin) };
  try { ctx.exemptions = JSON.parse(readFileSync(join(root, 'scripts/autopilot/foundations-check/floor.json'), 'utf8')).exemptions || {}; } catch { ctx.exemptions = {}; }
  const b64 = (o) => Buffer.from(o.content || '', 'base64').toString('utf8');
  ctx.wsFile = (path) => {
    try { return b64(api.get(`repos/${repos[1]}/contents/${path}?ref=main`)); } catch { return null; }
  };
  ctx.wsWorkflowFiles = () => {
    const out = [];
    for (const dir of ['.github/workflows', '.github/actions']) {
      let entries;
      try { entries = api.get(`repos/${repos[1]}/contents/${dir}?ref=main`); } catch { continue; }
      for (const e of Array.isArray(entries) ? entries : []) {
        if (e.type === 'file' && /\.ya?ml$/.test(e.name)) out.push({ path: e.path, text: ctx.wsFile(e.path) ?? '' });
      }
    }
    return out;
  };
  let hubBot = null;
  try { hubBot = readFileSync(join(root, '.github/workflows/merge-bot.yml'), 'utf8'); } catch { /* claim reports it */ }
  ctx.protectedList = hubBot ? protectedPathsFrom(hubBot) : null;
  const wsCaller = ctx.wsFile('.github/workflows/merge-bot-caller.yml');
  ctx.wsProtected = wsCaller ? protectedPathsFrom(wsCaller) : null;
  const strip = (p) => p.replace(/([?&])per_page=100&?/, '$1').replace(/[?&]$/, '');
  ctx.stuckRows = async () => {
    const data = collectStuck(repos[0], (path, repo) => api.list(`repos/${repo}/${strip(path)}`));
    return findStuck({ ...data, now });
  };
  const openIssues = () => api.list(`repos/${repos[0]}/issues?state=open`).filter((i) => !i.pull_request);
  ctx.openIssueNumbers = async () => openIssues().map((i) => i.number);
  ctx.lintProblems = async () => { try { return lintIssues(openIssues()); } catch { return null; } };
  ctx.minutesUsed = async () => {
    // First choice: the same cache the autopilot tick reads (issue 745) plus a scan of only the runs since it was written, so this takes seconds.
    // The cache is a running count kept by the planner and anyone who can edit the issue can change it (decision 0025: a soft cap). If the cache
    // cannot be read, or any repo could not be scanned, fall back to the full recount of the month below, which is slow.
    try {
      const issue = api.get(`repos/${repos[0]}/issues/745`);
      // env: {} so AUTOPILOT_MINUTES_USED (a test and tick override) can never put a planted number into this proof.
      const r = await readMinutesUsed(repos, { cache: parseCacheBody(issue.body), now, env: {} });
      if (Number.isFinite(r.used) && r.warnings.length === 0) {
        const through = Object.values(r.cache?.repos || {}).map((e) => e.through).sort()[0];
        ctx.minutesSource = `from the issue 745 cache plus runs since ${through || 'the start of the month'}, so it rests on an editable issue and can be low by up to 30 minutes of runs`;
        return r.used;
      }
    } catch { /* fall through to the full recount */ }
    ctx.minutesSource = 'from a full recount of the month (the issue 745 cache could not be used)';
    const month = new Date(now).toISOString().slice(0, 7);
    const list = async (path, key) => api.list(strip(path), { key, maxPages: 40 });
    let total = 0;
    for (const repo of repos) {
      const data = await collectMinutes(repo, month, { api: (p, k) => list(p, k) });
      total += summarise(data.runs, data.jobsByRun, month).totalMinutes;
    }
    return total;
  };
  return ctx;
}

export async function runClaims(ctx, { only = null } = {}) {
  const rows = [];
  for (const [id, title, fn] of CLAIMS) {
    if (only && !only.includes(id)) continue;
    let res;
    try { res = await fn(ctx); } catch (e) { res = fail(`could not check: ${String(e.message || e).split('\n')[0].slice(0, 200)}`); }
    rows.push({ id, title, ...res });
  }
  return rows;
}

export function formatRows(rows) {
  const lines = [];
  for (const r of rows) {
    lines.push(`${r.status}  ${r.id}  ${r.title}`);
    lines.push(`      ${r.detail}`);
    for (const x of r.extra || []) lines.push(`        - ${x}`);
  }
  const failed = rows.filter((r) => r.status !== 'PASS').length;
  lines.push('', `${rows.length - failed} PASS, ${failed} FAIL, ${rows.length} claims.`);
  return lines.join('\n');
}

// Throws an Error with a plain message for a bad command line. A flag that needs a value and has none is an error, never a crash.
export function parseArgs(argv) {
  const args = { only: null, merged: 60, json: false, goPublic: false, strings: null, repo: null, issues: true };
  const value = (flag, i) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--only') { args.only = value(a, i++).split(','); const bad = args.only.filter((id) => !CLAIMS.some((c) => c[0] === id)); if (bad.length) throw new Error(`--only names no such claim: ${bad.join(', ')}`); }
    else if (a === '--merged') args.merged = Number(value(a, i++));
    else if (a === '--json') args.json = true;
    else if (a === '--go-public') args.goPublic = true;
    else if (a === '--strings-file') args.strings = value(a, i++);
    else if (a === '--repo') args.repo = value(a, i++);
    else if (a === '--no-issues') args.issues = false;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (!(args.merged >= 5)) throw new Error('--merged must be a number, 5 or more');
  return args;
}

async function main(argv) {
  let args;
  try { args = parseArgs(argv); } catch (e) { console.error(`foundations-check: ${e.message}`); process.exit(2); }
  const root = resolve(fileURLToPath(import.meta.url), '..', '..', '..', '..');
  const api = makeGhApi();
  let rows;
  if (args.goPublic) {
    const { runGoPublic } = await import('./go-public.mjs');
    rows = await runGoPublic({ root, api, stringsFile: args.strings, repo: args.repo, repos: [HUB, WS], scanIssues: args.issues, buildContext });
  } else {
    rows = await runClaims(buildContext({ root, api, mergedLimit: args.merged }), { only: args.only });
  }
  if (args.json) console.log(JSON.stringify(rows, null, 2));
  else {
    console.log(formatRows(rows));
    if (!args.goPublic) console.log('\nNot covered by this script:\n' + NOT_COVERED.map((x) => `  - ${x}`).join('\n'));
  }
  process.exit(rows.length && rows.every((r) => r.status === 'PASS') ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
