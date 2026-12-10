#!/usr/bin/env node
// Link checker for knowledge base urls (issue #557, area #318, epic #178).
// Reads every `url` in content/kb/knowledge/ and content/kb/facts/ (source references) and
// `attribution.sourceUrl` in content/kb/pins/, asks each address once, and reports four classes:
//   dead         404 or 410
//   moved        301 or 302 (and 303, 307, 308), with the new address
//   unreachable  timeout, connection error, or a server answer we could not use (blocked, 5xx, 429)
//   ok           a 2xx answer
// Unreachable is NOT dead: some sandboxes cannot reach Learn pages (docs/research/learn-public-coverage.md).
//
// Usage:
//   node scripts/kb/links.mjs                       check every address found, print a report
//   node scripts/kb/links.mjs --registry <file>     also check addresses in a registry file (JSON, any `url` fields)
//   node scripts/kb/links.mjs --root <folder>       use another kb folder (default content/kb)
//   node scripts/kb/links.mjs --limit <n>           check at most n addresses (for a trial run)
//
// Exit 0 when nothing is dead, 1 when something is dead, 2 when the check could not run.
// Needs network, so it is NOT part of preflight. Tests (tests/kb-links.test.mjs) use a fake fetch.
// Polite: one request per host at a time, at least 1 second apart, HEAD first then GET on 405,
// two retries with growing waits, a User-Agent that names the project, no cookies.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const USER_AGENT = 'm365-kb-link-checker/1 (+https://github.com/Gnuminator/m365)';
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

// Every http(s) string stored under a key called `url` or `sourceUrl`, anywhere in a parsed JSON value.
export function urlsIn(value, out = []) {
  if (Array.isArray(value)) {
    for (const v of value) urlsIn(v, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if ((k === 'url' || k === 'sourceUrl') && typeof v === 'string' && /^https?:\/\//.test(v)) out.push(v);
      else urlsIn(v, out);
    }
  }
  return out;
}

// The address without its #fragment: a fragment never reaches the server.
export function stripFragment(url) {
  const i = url.indexOf('#');
  return i === -1 ? url : url.slice(0, i);
}

function jsonFiles(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => join(dir, f)) : [];
}

// Map of address (fragment removed) to the sorted list of files that use it.
export function collect(root, registryFile) {
  const files = [
    ...jsonFiles(join(root, 'knowledge')),
    ...jsonFiles(join(root, 'facts')),
    ...jsonFiles(join(root, 'pins')),
  ];
  if (registryFile) files.push(registryFile);
  const found = new Map();
  for (const file of files) {
    const urls = urlsIn(JSON.parse(readFileSync(file, 'utf8')));
    for (const u of urls) {
      const key = stripFragment(u);
      if (!found.has(key)) found.set(key, new Set());
      found.get(key).add(file);
    }
  }
  return new Map([...found].map(([u, set]) => [u, [...set].sort()]));
}

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One answer for one address. Never throws.
// opts: fetch (injected), sleep (injected), retries (default 2), baseWait (default 1000), timeoutMs (default 20000)
export async function checkUrl(url, opts = {}) {
  const doFetch = opts.fetch ?? globalThis.fetch;
  const sleep = opts.sleep ?? realSleep;
  const retries = opts.retries ?? 2;
  const baseWait = opts.baseWait ?? 1000;
  const timeoutMs = opts.timeoutMs ?? 20000;
  const ask = async (method) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      return await doFetch(url, { method, redirect: 'manual', headers: { 'user-agent': USER_AGENT }, signal: ctl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  let last = { class: 'unreachable', detail: 'no answer' };
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(baseWait * 2 ** (attempt - 1));
    try {
      let res = await ask('HEAD');
      if (res.status === 405 || res.status === 501) {
        await sleep(baseWait);
        res = await ask('GET');
      }
      const s = res.status;
      if (s === 404 || s === 410) return { class: 'dead', status: s, detail: `HTTP ${s}` };
      if (REDIRECTS.has(s)) {
        const loc = res.headers?.get?.('location') ?? null;
        return { class: 'moved', status: s, location: loc ? new URL(loc, url).href : null, detail: `HTTP ${s}` };
      }
      if (s >= 200 && s < 300) return { class: 'ok', status: s, detail: `HTTP ${s}` };
      // 403, 429, 5xx and anything else: could not be judged, so retry and then call it unreachable.
      last = { class: 'unreachable', status: s, detail: `HTTP ${s}` };
    } catch (e) {
      last = { class: 'unreachable', detail: e?.name === 'AbortError' ? 'timeout' : `connection error: ${String(e?.message ?? e).slice(0, 80)}` };
    }
  }
  return last;
}

// Check all addresses one after another. A pause of at least `gapMs` separates two requests to the same host,
// so there is never more than one request to a host at a time.
export async function checkAll(urls, opts = {}) {
  const sleep = opts.sleep ?? realSleep;
  const now = opts.now ?? Date.now;
  const gapMs = opts.gapMs ?? 1000;
  const lastAt = new Map();
  const results = [];
  for (const url of urls) {
    const host = new URL(url).host;
    const wait = (lastAt.get(host) ?? -Infinity) + gapMs - now();
    if (wait > 0) await sleep(wait);
    const r = await checkUrl(url, opts);
    lastAt.set(host, now());
    results.push({ url, ...r });
  }
  return results;
}

// Plain text report: dead first, then moved, then unreachable, then a count of ok.
export function report(results, usedBy = new Map()) {
  const by = (c) => results.filter((r) => r.class === c);
  const lines = [];
  const section = (title, rows, extra) => {
    lines.push(`${title}: ${rows.length}`);
    for (const r of rows) {
      lines.push(`  ${r.url}${extra(r)}`);
      for (const f of usedBy.get(r.url) ?? []) lines.push(`    used in ${f}`);
    }
  };
  section('dead (404 or 410)', by('dead'), (r) => ` (${r.detail})`);
  section('moved (redirect)', by('moved'), (r) => ` -> ${r.location ?? 'no location header'} (${r.detail})`);
  section('unreachable (timeout, connection error or unusable answer, not proof of a dead link)', by('unreachable'), (r) => ` (${r.detail})`);
  lines.push(`ok: ${by('ok').length}`);
  return lines.join('\n');
}

function parseArgs(argv) {
  const a = { root: 'content/kb', registry: null, limit: Infinity };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root') a.root = argv[++i];
    else if (argv[i] === '--registry') a.registry = argv[++i];
    else if (argv[i] === '--limit') a.limit = Number(argv[++i]);
    else return null;
  }
  return Number.isNaN(a.limit) || !a.root ? null : a;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    console.error('Usage: node scripts/kb/links.mjs [--root <folder>] [--registry <file>] [--limit <n>]');
    return 2;
  }
  let usedBy;
  try {
    usedBy = collect(args.root, args.registry);
  } catch (e) {
    console.error(`Could not read the records: ${e.message}`);
    return 2;
  }
  const urls = [...usedBy.keys()].slice(0, args.limit);
  console.log(`Checking ${urls.length} addresses`);
  const results = await checkAll(urls);
  console.log(report(results, usedBy));
  return results.some((r) => r.class === 'dead') ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => process.exit(code));
}
