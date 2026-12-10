// Shared helpers for the foundations check. Read only: nothing here writes to GitHub or to the repo.
// This folder is a guardrail path (scripts/autopilot/): the owner merges changes to it by hand.
import { execFileSync } from 'node:child_process';

export const PASS = 'PASS';
export const FAIL = 'FAIL';

export const pass = (detail, extra = []) => ({ status: PASS, detail, extra });
export const fail = (detail, extra = []) => ({ status: FAIL, detail, extra });

// A claim that looked at nothing proves nothing. Every claim that loops over things calls this first.
// "Checked 0 PRs" must never print PASS.
export function needAtLeast(count, min, what) {
  if (count < min) return fail(`looked at ${count} ${what}, need at least ${min}. A check that sees nothing cannot pass.`);
  return null;
}

// One page loop of our own: `gh api --paginate` can stop silently after the first page in some setups.
// `path` is a repo relative path such as `pulls?state=closed`. `key` names the array inside an object answer.
export function makeGhApi({ gh = process.env.FOUNDATIONS_CHECK_GH || 'gh' } = {}) {
  const get = (path) =>
    JSON.parse(execFileSync(gh, ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }));
  const list = (path, { key = null, maxPages = 30 } = {}) => {
    const out = [];
    for (let page = 1; page <= maxPages; page++) {
      const sep = path.includes('?') ? '&' : '?';
      const res = get(`${path}${sep}per_page=100&page=${page}`);
      const items = key ? res[key] : res;
      if (!Array.isArray(items)) throw new Error(`expected a list from ${path}`);
      out.push(...items);
      if (items.length < 100) return out;
    }
    return out;
  };
  return { get, list };
}

export const hoursAgo = (now, iso) => (now - Date.parse(iso)) / 36e5;

// Session and thread ids in free text: `session_01Abc...`, `cmsg_01Abc...`.
export function findIds(text = '') {
  return [...new Set((String(text).match(/\b(?:session|cmsg)_[A-Za-z0-9]{10,}/g) || []))];
}

// The pass line the merge bot matches: one whole line, nothing after "none open."
export const PASS_LINE = /^Review by (.+?): pass at ([0-9a-f]{40})\. Findings: none open\.\s*$/gm;

export function passesIn(body = '') {
  const out = [];
  // A pass line inside a ``` block is a quote, not a verdict.
  const text = String(body).replace(/```[\s\S]*?(?:```|$)/g, '').replace(/~~~[\s\S]*?(?:~~~|$)/g, '').replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  for (const m of text.matchAll(PASS_LINE)) out.push({ name: m[1], sha: m[2].toLowerCase() });
  return out;
}

// The labels a PR carried at the moment it was merged: replay the labeled and unlabeled events in order.
// A label added and taken off again (PR 644: ready-to-merge, then needs-owner, then a hand merge) is not "on" at merge time.
export function labelsAtMerge(events = []) {
  const on = new Set();
  const merged = events.find((e) => e.event === 'merged');
  const cut = merged ? Date.parse(merged.created_at) : Infinity; // a label change after the merge proves nothing about the merge
  // Event ids are ordered, so a label change in the same second as the merge is placed by id. Without ids, same second counts as after.
  const after = (e) => (merged && merged.id && e.id ? e.id > merged.id : Date.parse(e.created_at || 0) >= cut);
  const ordered = [...events].filter((e) => (e.event === 'labeled' || e.event === 'unlabeled') && !after(e)).sort((a, b) => Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0));
  for (const e of ordered) {
    const name = e.label?.name;
    if (!name) continue;
    if (e.event === 'labeled') on.add(name);
    else on.delete(name);
  }
  return on;
}

// Paths the merge bot refuses, from the `protected-paths: |` block of a caller workflow.
export function protectedPathsFrom(yaml = '') {
  const lines = yaml.split('\n');
  const start = lines.findIndex((l) => /^\s*protected-paths:\s*\|\s*$/.test(l));
  if (start < 0) return null;
  const indent = lines[start].match(/^\s*/)[0].length;
  const paths = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (line.match(/^\s*/)[0].length <= indent) break;
    paths.push(line.trim());
  }
  return paths;
}

// A path is protected when it equals a listed path or sits under a listed folder (ends with "/").
export const isProtected = (path, list) => list.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p));

// Plain `key: value` lines of docs/autopilot/settings.yml.
export function parseSettings(text = '') {
  const out = {};
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
