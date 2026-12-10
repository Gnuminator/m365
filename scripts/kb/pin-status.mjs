#!/usr/bin/env node
// Ask GitHub whether each pinned source repo is still there (issue #410, epic #104, area #106).
// For each content/kb/pins/*.json: one unauthenticated GET https://api.github.com/repos/<repo>.
//
// Usage:
//   node scripts/kb/pin-status.mjs                  print a JSON report, change nothing
//   node scripts/kb/pin-status.mjs --write          also move lastSeenLive forward for repos seen readable today
//   node scripts/kb/pin-status.mjs --pins <folder>  use another pins folder
//
// Found values and what they mean (an unauthenticated call cannot tell private from deleted):
//   live          200 and not archived
//   archived      200 and archived: true (still readable)
//   renamed       a redirect to another full name or id; newName is filled when the target could be read
//   gone          404 (or 451): deleted, private, or blocked. NEVER proof that the repo is retired
//   rate-limited  403 or 429 with x-ratelimit-remaining 0 or a retry-after header. Not gone, not checked
//   error         anything else (network failure, 5xx, other 403)
//
// This script never sets `status`, least of all `retired`. It reports `needsPerson: true` when the answer
// does not match what the pin says, and a person or the playbook (task #414) decides.
// Exit 0: nothing needs a person. Exit 1: a change was found or a pin could not be checked. Exit 2: bad usage.
// Not read here: repo contents, licences, branches.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const API = 'https://api.github.com/';
const HEADERS = { accept: 'application/vnd.github+json', 'user-agent': 'pin-status-check', 'x-github-api-version': '2022-11-28' };
const REDIRECTS = [301, 302, 307, 308];

function header(res, name) {
  return res && res.headers && typeof res.headers.get === 'function' ? res.headers.get(name) : null;
}

function isRateLimited(res) {
  if (res.status === 429) return true;
  if (res.status !== 403) return false;
  return header(res, 'x-ratelimit-remaining') === '0' || header(res, 'retry-after') !== null;
}

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

// Ask about one repo. Returns { found, detail, newName }. Never throws.
export async function lookupRepo(repo, fetchFn) {
  if (typeof repo !== 'string' || !REPO.test(repo)) return { found: 'error', detail: 'pin has no valid repo field', newName: null };
  let res;
  try {
    res = await fetchFn(`${API}repos/${repo}`, { headers: HEADERS, redirect: 'manual' });
  } catch (e) {
    return { found: 'error', detail: `could not ask: ${String(e && e.message).slice(0, 100)}`, newName: null };
  }
  if (isRateLimited(res)) return { found: 'rate-limited', detail: `HTTP ${res.status}, rate limit reached`, newName: null };
  if (REDIRECTS.includes(res.status)) return followRename(repo, res, fetchFn);
  if (res.status === 404 || res.status === 451) {
    return { found: 'gone', detail: `HTTP ${res.status}: deleted, private or blocked, not proof of retired`, newName: null };
  }
  if (res.status === 200) {
    const body = await readJson(res);
    if (!body || typeof body !== 'object') return { found: 'error', detail: 'HTTP 200 but the body was not JSON', newName: null };
    const name = typeof body.full_name === 'string' ? body.full_name : null;
    if (name && name.toLowerCase() !== repo.toLowerCase()) return { found: 'renamed', detail: 'HTTP 200 under another name', newName: name };
    return body.archived === true
      ? { found: 'archived', detail: 'HTTP 200, archived', newName: null }
      : { found: 'live', detail: 'HTTP 200', newName: null };
  }
  return { found: 'error', detail: `unexpected HTTP ${res.status}`, newName: null };
}

async function followRename(repo, res, fetchFn) {
  const location = header(res, 'location');
  const base = { found: 'renamed', detail: `HTTP ${res.status} redirect`, newName: null };
  if (!location || !location.startsWith(API)) return { ...base, detail: `${base.detail} to an address we do not follow` };
  try {
    const next = await fetchFn(location, { headers: HEADERS, redirect: 'manual' });
    if (isRateLimited(next)) return { ...base, detail: `${base.detail}, target not read (rate limit)` };
    if (next.status === 200) {
      const body = await readJson(next);
      if (body && typeof body.full_name === 'string') return { ...base, newName: body.full_name };
    }
    return { ...base, detail: `${base.detail}, target answered HTTP ${next.status}` };
  } catch {
    return { ...base, detail: `${base.detail}, target not read` };
  }
}

// Does the answer match what the pin says? Only a person (or the playbook) acts on a mismatch.
export function needsPerson(pinStatus, found) {
  if (found === 'rate-limited' || found === 'error') return true; // not checked, so not confirmed fine
  if (found === 'live') return pinStatus === 'retired'; // came back
  return true; // archived, renamed, gone: always a person's call
}

// The pin's lastSeenLive may move forward when the repo was readable today (live, archived, renamed).
export function nextLastSeen(pin, found, today) {
  const readable = found === 'live' || found === 'archived' || found === 'renamed';
  if (!readable) return pin.lastSeenLive ?? null;
  if (typeof pin.lastSeenLive === 'string' && pin.lastSeenLive >= today) return pin.lastSeenLive;
  return today;
}

export async function checkPin(pin, fetchFn, today) {
  const got = await lookupRepo(pin.repo, fetchFn);
  return {
    id: pin.id,
    repo: pin.repo,
    found: got.found,
    previous: pin.status ?? null,
    lastSeenLive: pin.lastSeenLive ?? null,
    newLastSeenLive: nextLastSeen(pin, got.found, today),
    newName: got.newName,
    needsPerson: needsPerson(pin.status, got.found),
    detail: got.detail,
  };
}

export function loadPins(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ file: join(dir, f), pin: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

export async function checkAll(entries, fetchFn, today) {
  const results = [];
  for (const { pin } of entries) results.push(await checkPin(pin, fetchFn, today));
  return results;
}

// Rewrite lastSeenLive in the pin files. Touches no other field.
export function writeLastSeen(entries, results) {
  let changed = 0;
  entries.forEach(({ file, pin }, i) => {
    const next = results[i].newLastSeenLive;
    if (next && next !== pin.lastSeenLive) {
      writeFileSync(file, `${JSON.stringify({ ...pin, lastSeenLive: next }, null, 2)}\n`);
      changed += 1;
    }
  });
  return changed;
}

async function main(argv) {
  let dir = join(fileURLToPath(new URL('../../content/kb/pins', import.meta.url)));
  let write = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--write') write = true;
    else if (argv[i] === '--pins' && argv[i + 1]) dir = argv[++i];
    else {
      console.error('usage: node scripts/kb/pin-status.mjs [--write] [--pins <folder>]');
      return 2;
    }
  }
  let entries;
  try {
    entries = loadPins(dir);
  } catch (e) {
    console.error(`cannot read pins: ${e.message}`);
    return 2;
  }
  const today = new Date().toISOString().slice(0, 10);
  const results = await checkAll(entries, fetch, today);
  console.log(JSON.stringify({ checkedAt: today, pins: results }, null, 2));
  if (write) writeLastSeen(entries, results);
  return results.some((r) => r.needsPerson) ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
