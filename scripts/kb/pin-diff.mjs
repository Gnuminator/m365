#!/usr/bin/env node
// Diff two commits of a pinned repo into a changed file list (issue #460, epic #124).
// The cheapest change signal for repo sources: which files changed between two commits, inside the paths we care about.
//
// Usage: node scripts/kb/pin-diff.mjs <pin id> <from commit> <to commit> [paths...] --repo <local clone> [--pins <pins folder>]
//
// - Works on a local clone only. No network: it runs `git diff` and nothing else.
// - The pin (content/kb/pins/<pin id>.json) gives the repo name and the pathScope. With no paths given, the pathScope is used.
//   Paths given must be plain relative paths inside the pathScope (same rule as the knowledge base validator).
// - Commits are hex ids (7 to 40 characters), never branch names, so a value can not be read as a git option.
// - Output is JSON on stdout, files sorted by path. Renames are `renamed` with oldPath. Binary files have null line counts.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultScopeDir, effectiveScope } from './pin-scope.mjs';

const HEX = /^[0-9a-f]{7,40}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function cleanPath(p) {
  return typeof p === 'string' && p !== '' && !p.startsWith('/') && !p.includes('\\') && !p.includes('\0') && p.split('/').every((x) => x !== '' && x !== '.' && x !== '..');
}

function inScope(path, scope) {
  return scope.some((s) => {
    const base = s.replace(/\/+$/, '');
    return path === base || path.startsWith(base + '/');
  });
}

function git(repoDir, args) {
  // Fixed argument list, no shell. Config that could run programs is switched off.
  return execFileSync('git', ['-C', repoDir, '-c', 'core.fsmonitor=false', '-c', 'diff.external=', ...args], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
  });
}

// `git diff --name-status -M -z`: "M\0path\0" and "R100\0old\0new\0".
function parseNameStatus(out) {
  const t = out.split('\0');
  const rows = [];
  for (let i = 0; i < t.length; ) {
    const code = t[i++];
    if (!code) continue;
    if (code[0] === 'R' || code[0] === 'C') {
      rows.push({ code: code[0], oldPath: t[i++], path: t[i++] });
    } else {
      rows.push({ code: code[0], path: t[i++] });
    }
  }
  return rows;
}

// `git diff --numstat -M -z`: "added\tremoved\tpath\0" and "added\tremoved\t\0old\0new\0".
function parseNumstat(out) {
  const t = out.split('\0');
  const map = new Map();
  for (let i = 0; i < t.length; ) {
    const head = t[i++];
    if (!head) continue;
    const m = head.match(/^(-|\d+)\t(-|\d+)\t(.*)$/s);
    if (!m) continue;
    let path = m[3];
    if (path === '') {
      i++; // old path of a rename
      path = t[i++];
    }
    map.set(path, { added: m[1] === '-' ? null : Number(m[1]), removed: m[2] === '-' ? null : Number(m[2]) });
  }
  return map;
}

const STATUS = { A: 'added', M: 'changed', D: 'removed', R: 'renamed', C: 'added', T: 'changed' };

export function pinDiff({ pin, from, to, paths = [], repoDir, pinsDir }) {
  if (!SLUG.test(pin || '')) throw new Error(`pin id ${JSON.stringify(pin)} is not a plain slug`);
  for (const [name, v] of [['from', from], ['to', to]]) {
    if (!HEX.test(v || '')) throw new Error(`${name} must be a commit id in hex (7 to 40 characters), got ${JSON.stringify(v)}`);
  }
  if (!repoDir || !existsSync(repoDir)) throw new Error('--repo must point at a local clone');
  const pinFile = join(pinsDir, `${pin}.json`);
  if (!existsSync(pinFile)) throw new Error(`no pin record ${pinFile}`);
  const rec = JSON.parse(readFileSync(pinFile, 'utf8'));
  rec.pathScope = effectiveScope(rec, defaultScopeDir(pinsDir));
  if (rec.type !== 'source-pin' || !Array.isArray(rec.pathScope) || rec.pathScope.length === 0) throw new Error(`${pinFile} is not a usable source pin`);
  for (const p of paths) {
    if (!cleanPath(p)) throw new Error(`path ${JSON.stringify(p)} must be a plain relative path with no .. or . parts`);
    if (!inScope(p, rec.pathScope)) throw new Error(`path ${p} is outside the pin's pathScope`);
  }
  const limit = paths.length ? paths : rec.pathScope.map((s) => s.replace(/\/+$/, ''));
  const common = ['diff', '--no-ext-diff', '--no-textconv', '-M', '-z'];
  const tail = [from, to, '--', ...limit];
  const rows = parseNameStatus(git(repoDir, [...common, '--name-status', ...tail]));
  const nums = parseNumstat(git(repoDir, [...common, '--numstat', ...tail]));
  const files = rows.map((r) => {
    const n = nums.get(r.path) || { added: 0, removed: 0 };
    const f = { path: r.path, status: STATUS[r.code] || 'changed', added: n.added, removed: n.removed };
    if (r.oldPath) f.oldPath = r.oldPath;
    return f;
  });
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const count = (s) => files.filter((f) => f.status === s).length;
  return {
    pin,
    repo: rec.repo,
    from,
    to,
    paths: limit,
    summary: { added: count('added'), changed: count('changed'), removed: count('removed'), renamed: count('renamed') },
    files,
  };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = { repo: null, pins: new URL('../../content/kb/pins/', import.meta.url).pathname };
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo') opt.repo = args[++i];
    else if (args[i] === '--pins') opt.pins = args[++i];
    else pos.push(args[i]);
  }
  const [pin, from, to, ...paths] = pos;
  try {
    if (!pin || !from || !to) throw new Error('usage: pin-diff.mjs <pin> <from> <to> [paths...] --repo <local clone> [--pins <folder>]');
    process.stdout.write(JSON.stringify(pinDiff({ pin, from, to, paths, repoDir: opt.repo, pinsDir: opt.pins }), null, 2) + '\n');
  } catch (e) {
    console.error(`pin-diff: ${e.message}`);
    process.exit(2);
  }
}
