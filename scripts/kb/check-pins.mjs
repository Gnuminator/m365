#!/usr/bin/env node
// Check that every source pin points at something real (issue #409, epic #104).
// For each content/kb/pins/*.json: the commit exists, every pathScope folder exists at that commit,
// and the licence file named in licenceUrl exists at that commit.
//
// Usage:
//   node scripts/kb/check-pins.mjs                          online, through `gh api` (needs network and gh signed in)
//   node scripts/kb/check-pins.mjs --clones <folder>        offline, <folder>/<owner>__<name> is a local clone of each repo
//   node scripts/kb/check-pins.mjs --pins <folder>          use another pins folder
//
// Output: one block per pin on stdout. Exit 0 when every check passes, 1 when a pin is broken,
// 2 when the checks could not run (bad usage, unreadable pin file). A check that could not be asked
// (no network, no clone) counts as broken, never as passed.
// Not read here: file contents. This only checks that things exist, not that the licence text is right.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defaultScopeDir, effectiveScope } from './pin-scope.mjs';

const HEX40 = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function cleanPath(p) {
  return typeof p === 'string' && p !== '' && !p.startsWith('/') && !p.includes('\\') && !p.includes('\0') && !p.startsWith('-') && p.split('/').every((x) => x !== '' && x !== '.' && x !== '..');
}

// The licence file path comes from licenceUrl: https://github.com/<repo>/blob/<commit>/<path>.
// Returns null when the url is missing or does not match this pin's repo and commit.
export function licencePath(pin) {
  if (typeof pin.licenceUrl !== 'string') return null;
  const prefix = `https://github.com/${pin.repo}/blob/${pin.commit}/`;
  if (!pin.licenceUrl.startsWith(prefix)) return null;
  const path = pin.licenceUrl.slice(prefix.length);
  return cleanPath(path) ? path : null;
}

// A backend answers two questions: does the commit exist, does the path exist at that commit.
// Each returns { ok: boolean, detail: string }. A backend never throws for "not found".
export function ghBackend(run = defaultGh) {
  return {
    commitExists(repo, sha) {
      return run(`repos/${repo}/commits/${sha}`);
    },
    pathExists(repo, sha, path) {
      return run(`repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${sha}`);
    },
  };
}

function defaultGh(endpoint) {
  try {
    execFileSync('gh', ['api', endpoint, '--silent'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 });
    return { ok: true, detail: 'found' };
  } catch (e) {
    const err = String(e.stderr || e.message).trim().split('\n')[0].slice(0, 120);
    return { ok: false, detail: /404|Not Found/.test(err) ? 'not found (404)' : `could not ask: ${err}` };
  }
}

export function cloneBackend(clonesDir, git = defaultGit) {
  const dirFor = (repo) => join(clonesDir, repo.replace('/', '__'));
  const need = (repo) => (existsSync(dirFor(repo)) ? null : { ok: false, detail: `no local clone at ${dirFor(repo)}` });
  return {
    commitExists(repo, sha) {
      return need(repo) || git(dirFor(repo), ['cat-file', '-e', `${sha}^{commit}`]);
    },
    pathExists(repo, sha, path) {
      return need(repo) || git(dirFor(repo), ['cat-file', '-e', `${sha}:${path}`]);
    },
  };
}

function defaultGit(dir, args) {
  try {
    execFileSync('git', ['-C', dir, '-c', 'core.fsmonitor=false', ...args], { stdio: 'ignore', env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
    return { ok: true, detail: 'found' };
  } catch {
    return { ok: false, detail: 'not found' };
  }
}

export function checkPin(pin, backend) {
  const result = { id: pin.id, repo: pin.repo, commit: pin.commit, checks: [] };
  const add = (name, r) => result.checks.push({ name, ok: r.ok, detail: r.detail });
  if (typeof pin.repo !== 'string' || !REPO.test(pin.repo)) {
    add('repo name', { ok: false, detail: `${JSON.stringify(pin.repo)} is not owner/name` });
  } else if (typeof pin.commit !== 'string' || !HEX40.test(pin.commit)) {
    add('commit', { ok: false, detail: 'not a 40 character commit id' });
  } else {
    add('commit', backend.commitExists(pin.repo, pin.commit));
    for (const p of Array.isArray(pin.pathScope) ? pin.pathScope : []) {
      const path = String(p).replace(/\/+$/, '');
      add(`path ${p}`, cleanPath(path) ? backend.pathExists(pin.repo, pin.commit, path) : { ok: false, detail: 'not a plain relative path' });
    }
    if (!Array.isArray(pin.pathScope) || pin.pathScope.length === 0) add('path scope', { ok: false, detail: 'pathScope is empty' });
    const lic = licencePath(pin);
    if (lic) {
      const r = backend.pathExists(pin.repo, pin.commit, lic);
      add(`licence file ${lic}`, r);
    } else {
      add('licence file', { ok: false, detail: 'licenceUrl missing or not a blob url for this repo and commit' });
    }
  }
  result.ok = result.checks.every((c) => c.ok);
  return result;
}

export function checkAll(pins, backend) {
  return pins.map((p) => checkPin(p, backend));
}

export function format(results) {
  const lines = [];
  for (const r of results) {
    lines.push(`${r.ok ? 'OK    ' : 'BROKEN'} ${r.id} (${r.repo} @ ${String(r.commit).slice(0, 8)})`);
    for (const c of r.checks) lines.push(`  ${c.ok ? 'ok    ' : 'FAIL  '} ${c.name}${c.detail ? `: ${c.detail}` : ''}`);
  }
  const bad = results.filter((r) => !r.ok).length;
  lines.push(`${results.length} pins checked, ${bad} broken`);
  return lines.join('\n');
}

/** Pins with their effective pathScope: the pin file's paths plus the fragments in content/kb-pin-scope. */
export function loadPins(dir, scopeDir = defaultScopeDir(dir)) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
    .map((p) => ({ ...p, pathScope: effectiveScope(p, scopeDir) }));
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = { clones: null, pins: new URL('../../content/kb/pins/', import.meta.url).pathname };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--clones') opt.clones = args[++i];
    else if (args[i] === '--pins') opt.pins = args[++i];
    else {
      console.error(`check-pins: unknown argument ${args[i]}`);
      process.exit(2);
    }
  }
  let pins;
  try {
    pins = loadPins(opt.pins);
  } catch (e) {
    console.error(`check-pins: ${e.message}`);
    process.exit(2);
  }
  const results = checkAll(pins, opt.clones ? cloneBackend(opt.clones) : ghBackend());
  process.stdout.write(format(results) + '\n');
  process.exit(results.every((r) => r.ok) && results.length > 0 ? 0 : 1);
}
