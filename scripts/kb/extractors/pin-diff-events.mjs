#!/usr/bin/env node
// Extractor pin-diff-events (issue #461, area #126, epic #124).
// Turns the changed file list from scripts/kb/pin-diff.mjs (#460) into candidate change events.
// Follows docs/design/extractor-contract.md: reader only, no network, no file text in any candidate, sorted output.
//
// Usage: node scripts/kb/extractors/pin-diff-events.mjs <pin id> <from commit> <to commit> --repo <local clone>
//          --services a,b [--published YYYY-MM-DD] [--out <staging folder>] [--pins <pins folder>]
//
// Kind rule (Assumption, issue #461): a new file is `new`. A changed file whose removed lines contain a word from
// DEPRECATION_WORDS is `deprecation`. Everything else (changed, renamed, removed file, binary file) is `changed`.
// Every candidate is `status: lead`, `tier: 1`, because only a page checked later can confirm it (change-tracking.md 3.1).
// Titles and summaries are built from the path and counts only. The file text is read for the word test and never copied.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pinDiff } from '../pin-diff.mjs';

export const EXTRACTOR = 'pin-diff-events 1';

// Assumption (issue #461): the first word list. Matched case insensitive against removed lines only.
export const DEPRECATION_WORDS = ['deprecat', 'retire', 'end of support', 'no longer'];

const PLAIN_PATH = /^[A-Za-z0-9._\/-]+$/;
const SERVICES = ['entra', 'exchange', 'intune', 'autopilot', 'defender', 'defender-endpoint', 'sharepoint', 'purview', 'azure', 'teams', 'powershell', 'graph', 'm365-admin'];

export function hasDeprecationWord(lines) {
  return lines.some((l) => {
    const t = l.toLowerCase();
    return DEPRECATION_WORDS.some((w) => t.includes(w));
  });
}

// The one place the kind rule lives. `removedLines` are the removed lines of a changed file (strings).
export function kindFor(status, removedLines = []) {
  if (status === 'added') return 'new';
  if (status === 'changed' && hasDeprecationWord(removedLines)) return 'deprecation';
  return 'changed';
}

function sorted(o) {
  if (Array.isArray(o)) return o.map(sorted);
  if (o && typeof o === 'object') return Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])]));
  return o;
}
export const toJson = (o) => JSON.stringify(sorted(o), null, 2) + '\n';

// diff: result of pinDiff(). removedByPath: Map path -> removed lines. Returns { candidates, dropped }.
export function buildCandidates({ diff, removedByPath = new Map(), services, published, retrieved }) {
  if (!Array.isArray(services) || services.length === 0 || !services.every((s) => SERVICES.includes(s))) {
    throw new Error('services must be a non empty list from the fixed services list');
  }
  const candidates = [];
  const dropped = [];
  for (const f of diff.files) {
    if (!PLAIN_PATH.test(f.path) || f.path.length > 200) {
      dropped.push({ path: f.path, reason: 'path-not-plain' });
      continue;
    }
    const kind = kindFor(f.status, removedByPath.get(f.path) || []);
    const hash = createHash('sha1').update(`${diff.pin}\0${diff.to}\0${f.path}`).digest('hex').slice(0, 10);
    const base = f.path.split('/').pop().replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'file';
    const counts = f.added === null ? 'binary file' : `${f.added} lines added, ${f.removed} removed`;
    const what = { added: 'was added', changed: 'changed', removed: 'was removed', renamed: 'was renamed' }[f.status] || 'changed';
    candidates.push({
      schema: 'change-event/1',
      type: 'change-event',
      id: `${diff.pin}-${base}-${hash}`.slice(0, 80).replace(/-+$/, ''),
      source: diff.pin,
      sourceUrl: `https://github.com/${diff.repo}/blob/${diff.to}/${f.path}`,
      retrieved,
      published,
      title: `${f.path} ${what} in ${diff.repo}`,
      kind,
      services: [...services].sort(),
      summary: `Candidate from a pin diff, ${diff.from.slice(0, 7)} to ${diff.to.slice(0, 7)}: ${counts}. Kind ${kind} comes from the script rule, not from reading the page.`,
      tier: 1,
      status: 'lead',
      pin: { pin: diff.pin, path: f.path },
      attribution: {
        credit: `${diff.repo} (Microsoft documentation source, see pin ${diff.pin} for the credit text)`,
        licenceNote: `See the licence fields of pin ${diff.pin}.`,
      },
      affects: [],
    });
  }
  candidates.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { candidates, dropped };
}

// Removed lines of one file between two commits. git only, no shell, no network.
export function removedLines(repoDir, from, to, path) {
  const out = execFileSync('git', ['-C', repoDir, '-c', 'core.fsmonitor=false', '-c', 'diff.external=', 'diff', '--no-ext-diff', '--no-textconv', '-U0', '-M', from, to, '--', path], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
  });
  return out.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')).map((l) => l.slice(1));
}

export function run({ pin, from, to, repoDir, pinsDir, services, published, retrieved, outDir }) {
  const diff = pinDiff({ pin, from, to, repoDir, pinsDir });
  const removedByPath = new Map();
  for (const f of diff.files) {
    if (f.status === 'changed' && f.removed) removedByPath.set(f.path, removedLines(repoDir, diff.from, diff.to, f.path));
  }
  const { candidates, dropped } = buildCandidates({ diff, removedByPath, services, published, retrieved });
  const runId = `pin-diff-events-${pin}-${retrieved.replace(/[-:]/g, '')}`;
  const dir = join(outDir, runId);
  mkdirSync(join(dir, 'candidates'), { recursive: true });
  for (const c of candidates) writeFileSync(join(dir, 'candidates', `${c.id}.json`), toJson(c));
  const summary = {
    extractor: EXTRACTOR,
    pin,
    glob: diff.paths.join(','),
    run: runId,
    started: retrieved,
    ended: retrieved,
    filesMatched: diff.files.length,
    filesRead: diff.files.length,
    filesSkipped: [],
    candidates: candidates.length,
    dropped,
    droppedMixedOutput: 0,
    errors: [],
    exit: 0,
  };
  writeFileSync(join(dir, 'summary.json'), toJson(summary));
  return { dir, summary, candidates };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = { repo: null, services: null, published: null, out: 'staging', pins: new URL('../../../content/kb/pins/', import.meta.url).pathname };
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo') opt.repo = args[++i];
    else if (args[i] === '--services') opt.services = (args[++i] || '').split(',');
    else if (args[i] === '--published') opt.published = args[++i];
    else if (args[i] === '--out') opt.out = args[++i];
    else if (args[i] === '--pins') opt.pins = args[++i];
    else pos.push(args[i]);
  }
  try {
    const [pin, from, to] = pos;
    if (!pin || !from || !to || !opt.repo || !opt.services) throw new Error('usage: pin-diff-events.mjs <pin> <from> <to> --repo <clone> --services a,b [--published YYYY-MM-DD] [--out folder]');
    const retrieved = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const r = run({ pin, from, to, repoDir: opt.repo, pinsDir: opt.pins, services: opt.services, published: opt.published || retrieved.slice(0, 10), retrieved, outDir: opt.out });
    process.stdout.write(`${r.summary.candidates} candidates in ${r.dir}\n`);
  } catch (e) {
    console.error(`pin-diff-events: ${e.message}`);
    process.exit(2);
  }
}
