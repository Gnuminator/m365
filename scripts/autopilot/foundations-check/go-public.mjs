// Go public scan: is a repo safe to flip public? Read only. Run it with
//   node scripts/autopilot/foundations-check/run.mjs --go-public --strings-file PATH [--repo owner/name] [--no-issues]
//
// What it does, per repo:
// - clones a fresh mirror into a temp folder (all branches, tags and refs/pull/*), and deletes it at the end
// - scans EVERY blob that any ref can reach (not only main) for the personal strings in the strings file
//   and for secret shapes (the rules of scripts/secret-scan.mjs, no size limit, binary files included)
// - scans commit messages, author and committer names and emails, and tag messages
// - scans issue and pull request titles and bodies and comments through the API (skip with --no-issues: that FAILS the claim)
// - checks that every workflow sha pin is on main
// - checks a decision file records GitHub Support's written confirmation
// The strings file is never in the repo: one string per line, blank lines and lines starting with # ignored, case blind.
// A hit prints the number of the string and where it was found, never the string itself.
// This folder is a guardrail path (scripts/autopilot/): the owner merges changes to it by hand.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RULES } from '../../secret-scan.mjs';
import { pass, fail } from './lib.mjs';

// One entry per line. A line in the git filter-repo form `old==>new` (the history scrub list) counts as `old`.
// `regex:` lines become case blind regular expressions (a leading `(?i)` is dropped, that is already the default);
// anything else, with or without a `literal:` prefix, is a plain case blind string.
// A line that cannot be read stops the run and names its line number, never its text.
export function loadStrings(text) {
  const out = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    const l = raw.trim();
    if (!l || l.startsWith('#')) return;
    const old = l.split('==>')[0];
    if (/^regex:/.test(old)) {
      const src = old.replace(/^regex:/, '').replace(/^\(\?i\)/, '');
      try { out.push(new RegExp(src, 'i')); } catch { throw new Error(`strings file line ${idx + 1}: not a usable regular expression`); }
    } else {
      const s = old.replace(/^literal:/, '').trim().normalize('NFC').toLowerCase();
      if (s) out.push(s);
    }
  });
  return out;
}

const matches = (s, text, lower) => (typeof s === 'string' ? lower.includes(s) : s.test(text));

// Pure. Which of the strings appear in `text` (by 1 based number), and which secret rules match.
export function scanText(text, strings, rules = RULES) {
  text = text.normalize('NFC'); // an accented letter written as base letter plus accent is the same word
  const lower = text.toLowerCase();
  const stringHits = [];
  strings.forEach((s, i) => { if (matches(s, text, lower)) stringHits.push(i + 1); });
  const ruleHits = rules.filter((r) => r.re.test(text)).map((r) => r.name);
  return { stringHits, ruleHits };
}

const group = (ref) => (ref.startsWith('refs/heads/') ? 'branches' : ref.startsWith('refs/tags/') ? 'tags' : ref.startsWith('refs/pull/') ? 'pull' : 'other');

function git(dir, args, opts = {}) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: opts.buffer ? 'buffer' : 'utf8', maxBuffer: 1024 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'], input: opts.input });
}

// Scans a mirror. Returns { refCounts, groupHits, blobsScanned, secretHits, metaHits, notScanned }.
export function scanMirror(dir, strings) {
  const refs = git(dir, ['for-each-ref', '--format=%(refname)']).split('\n').filter(Boolean);
  const refCounts = { branches: 0, tags: 0, pull: 0, other: 0 };
  for (const r of refs) refCounts[group(r)]++;

  // Every object reachable from any ref: "<oid> <path>" lines. A blob is named once, with the first path seen.
  const listing = git(dir, ['rev-list', '--objects', '--all']).split('\n').filter(Boolean);
  const pathOf = new Map();
  for (const l of listing) { const i = l.indexOf(' '); if (i > 0) pathOf.set(l.slice(0, i), l.slice(i + 1)); }
  const oids = listing.map((l) => l.split(' ')[0]);
  const batch = spawnSync('git', ['-C', dir, 'cat-file', '--batch'], { input: oids.join('\n') + '\n', maxBuffer: 2 * 1024 * 1024 * 1024 });
  if (batch.status !== 0) throw new Error(`git cat-file failed: ${String(batch.stderr).slice(0, 200)}`);
  const buf = batch.stdout;
  const hitBlobs = new Map(); // oid -> { stringHits, ruleHits }
  let blobsScanned = 0;
  const notScanned = [];
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(0x0a, pos);
    if (nl < 0) break;
    const [oid, type, sizeStr] = buf.toString('latin1', pos, nl).split(' ');
    if (type === 'missing') { notScanned.push(oid); pos = nl + 1; continue; }
    const size = Number(sizeStr);
    const body = buf.subarray(nl + 1, nl + 1 + size);
    pos = nl + 1 + size + 1;
    if (type !== 'blob') continue;
    blobsScanned++;
    // Every common text encoding: bytes as latin1 (finds ASCII), real UTF-8 (finds accented letters), UTF-16 both orders.
    // Not covered: compressed or encoded content (gzip, base64). The output says so.
    const decoded = [body.toString('latin1'), body.toString('utf8')];
    // UTF-16 always, not only when a zero byte shows: non-Latin text in UTF-16 has none.
    decoded.push(body.subarray(0, body.length - (body.length % 2)).toString('utf16le'), Buffer.from(body.subarray(0, body.length - (body.length % 2))).swap16().toString('utf16le'));
    const results = decoded.map((t) => scanText(t, strings));
    const stringHits = [...new Set(results.flatMap((r) => r.stringHits))];
    const ruleHits = [...new Set(results.flatMap((r) => r.ruleHits))];
    if (stringHits.length || ruleHits.length) hitBlobs.set(oid, { stringHits, ruleHits, path: pathOf.get(oid) || '(no path)' });
  }

  // Which ref groups reach a hit blob.
  const groupHits = { branches: new Set(), tags: new Set(), pull: new Set(), other: new Set() };
  if (hitBlobs.size) {
    for (const g of Object.keys(groupHits)) {
      const gRefs = refs.filter((r) => group(r) === g);
      if (!gRefs.length) continue;
      const reach = new Set(git(dir, ['rev-list', '--objects', ...gRefs]).split('\n').map((l) => l.split(' ')[0]));
      for (const oid of hitBlobs.keys()) if (reach.has(oid)) groupHits[g].add(oid);
    }
  }

  // File and folder names, in every version (the listing names every path that ever existed).
  const pathText = [...new Set(listing.map((l) => l.slice(l.indexOf(' ') + 1)).filter((p) => p && !/^[0-9a-f]{40}$/.test(p)))].join('\n');
  const pathRes = scanText(`${pathText}\n${refs.join('\n')}`, strings); // ref names (branches, tags, pull) too

  // Commit messages, names and emails, tag messages.
  const meta = git(dir, ['log', '--all', '--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e']).split('\x1e');
  const metaHits = [];
  for (const rec of meta) {
    const text = rec.trim();
    if (!text) continue;
    const res = scanText(text, strings);
    if (res.stringHits.length || res.ruleHits.length) metaHits.push({ commit: text.slice(0, 12), ...res });
  }
  const tagText = refs.filter((r) => r.startsWith('refs/tags/')).map((r) => git(dir, ['for-each-ref', '--format=%(contents)%(taggername)%(taggeremail)', r])).join('\n');
  const tagRes = scanText(tagText, strings);
  if (tagRes.stringHits.length || tagRes.ruleHits.length) metaHits.push({ commit: '(tag messages)', ...tagRes });
  if (pathRes.stringHits.length) metaHits.push({ commit: '(file or folder names)', ...pathRes });

  return { refCounts, hitBlobs, groupHits, blobsScanned, metaHits, notScanned };
}

function cloneMirror(repo, dest) {
  // git over https goes through the agent proxy; a signed in gh supplies the token for a private repo when needed.
  let extra = [];
  try {
    const token = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (token) extra = ['-c', `http.extraheader=Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`];
  } catch { /* fall back to whatever git can do unauthenticated or with env credentials */ }
  execFileSync('git', [...extra, 'clone', '--mirror', '--quiet', `https://github.com/${repo}.git`, dest], { stdio: ['ignore', 'pipe', 'pipe'] });
  // A plain mirror clone may not fetch refs/pull/*. Ask for them explicitly, then count again in the scan.
  try { execFileSync('git', [...extra, '-C', dest, 'fetch', '--quiet', 'origin', '+refs/pull/*:refs/pull/*'], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch { /* counted: pull refs 0 fails the claim */ }
}

const where = (g) => ['branches', 'tags', 'pull', 'other'].filter((k) => g[k].size).map((k) => `${k} (${g[k].size} blob(s))`).join(', ');

export async function runGoPublic({ root, api, stringsFile, repo, repos, scanIssues, buildContext, cloneFn = cloneMirror, scanFn = scanMirror }) {
  const rows = [];
  const push = (id, title, res) => rows.push({ id, title, ...res });
  const targets = repo ? [repo] : repos;

  let strings = [];
  if (!stringsFile) push('gp-strings-file', 'A strings file was given', fail('no --strings-file, so personal strings were not checked. Pass the private list (never commit it).'));
  else {
    strings = loadStrings(readFileSync(stringsFile, 'utf8'));
    if (!strings.length) push('gp-strings-file', 'A strings file was given', fail('the strings file has no strings'));
    else push('gp-strings-file', 'A strings file was given', pass(`${strings.length} string(s) loaded`));
  }

  for (const r of targets) {
    const tmp = mkdtempSync(join(tmpdir(), 'fc-mirror-'));
    try {
      const dest = join(tmp, 'mirror.git');
      try { cloneFn(r, dest); } catch (e) { push(`gp-mirror:${r}`, `${r}: fresh mirror`, fail(`could not clone: ${String(e.stderr || e.message).split('\n')[0].slice(0, 160)}`)); continue; }
      const s = scanFn(dest, strings);
      const c = s.refCounts;
      push(`gp-refs:${r}`, `${r}: every ref was fetched`, c.branches > 0 && c.pull > 0
        ? pass(`${c.branches} branch(es), ${c.tags} tag(s), ${c.pull} pull ref(s), ${c.other} other`)
        : fail(`${c.branches} branch(es), ${c.pull} pull ref(s): refs/pull/* did not come down, so history held there was not scanned`));
      push(`gp-blobs:${r}`, `${r}: all history was scanned`, s.blobsScanned > 0 && !s.notScanned.length
        ? pass(`${s.blobsScanned} file versions scanned as latin1, UTF-8 and UTF-16, no size skips. Compressed or base64 content is not decoded`)
        : fail(`${s.blobsScanned} file versions scanned, ${s.notScanned.length} object(s) missing from the mirror`));
      const sh = Object.fromEntries(Object.entries(s.groupHits).map(([k, v]) => [k, new Set([...v].filter((o) => s.hitBlobs.get(o).stringHits.length))]));
      const stringBlobs = [...s.hitBlobs.entries()].filter(([, h]) => h.stringHits.length);
      push(`gp-strings:${r}`, `${r}: no personal string in any ref`, !strings.length
        ? fail('no strings to look for')
        : stringBlobs.length || s.metaHits.some((m) => m.stringHits.length)
          ? fail(`personal strings found in ${stringBlobs.length} file version(s) and ${s.metaHits.filter((m) => m.stringHits.length).length} commit or tag message(s). Reachable from: ${where(sh) || 'commit messages only'}`,
            stringBlobs.slice(0, 5).map(([, h]) => `${h.path} (string ${h.stringHits.join(', ')})`))
          : pass('no string found in any file version, commit, author field or tag'));
      const secretBlobs = [...s.hitBlobs.entries()].filter(([, h]) => h.ruleHits.length);
      const ss = Object.fromEntries(Object.entries(s.groupHits).map(([k, v]) => [k, new Set([...v].filter((o) => s.hitBlobs.get(o).ruleHits.length))]));
      push(`gp-secrets:${r}`, `${r}: no secret shape in any ref`, secretBlobs.length || s.metaHits.some((m) => m.ruleHits.length)
        ? fail(`secret shapes in ${secretBlobs.length} file version(s). Reachable from: ${where(ss) || 'commit messages only'}`, secretBlobs.slice(0, 5).map(([, h]) => `${h.path} (${h.ruleHits.join(', ')})`))
        : pass(`${RULES.length} secret rules, whole history, no match`));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }

    // Issues, pull requests and their comments.
    if (!scanIssues) push(`gp-issues:${r}`, `${r}: issue and PR text`, fail('skipped with --no-issues, so issue and PR text was not checked'));
    else if (!strings.length) push(`gp-issues:${r}`, `${r}: issue and PR text`, fail('no strings to look for'));
    else {
      try {
        const items = api.list(`repos/${r}/issues?state=all`, { maxPages: 100 });
        const comments = api.list(`repos/${r}/issues/comments`, { maxPages: 300 });
        const hits = [];
        for (const i of items) { const x = scanText(`${i.title}\n${i.body || ''}`, strings, RULES); if (x.stringHits.length || x.ruleHits.length) hits.push(`#${i.number}`); }
        for (const c of comments) { const x = scanText(c.body || '', strings, RULES); if (x.stringHits.length || x.ruleHits.length) hits.push(`comment ${c.id}`); }
        push(`gp-issues:${r}`, `${r}: issue and PR text`, items.length === 0 ? fail('no issues came back') : hits.length ? fail(`${hits.length} issue, PR or comment text(s) hold a personal string or secret shape`, hits.slice(0, 8)) : pass(`${items.length} issues and PRs and ${comments.length} comments, no match`));
      } catch (e) { push(`gp-issues:${r}`, `${r}: issue and PR text`, fail(`could not read issue text: ${String(e.message).split('\n')[0].slice(0, 120)}`)); }
    }
  }

  // Pins on main and the Support confirmation.
  if (buildContext) {
    try {
      const { pinsOnMain } = await import('./claims.mjs');
      const res = await pinsOnMain(buildContext({ root, api }));
      push('gp-pins', 'Every workflow sha pin is on main', res);
    } catch (e) { push('gp-pins', 'Every workflow sha pin is on main', fail(`could not check: ${String(e.message).split('\n')[0]}`)); }
  }
  const dir = join(root, 'docs', 'decisions');
  const confirmed = readdirSync(dir).filter((f) => /\.md$/.test(f)).filter((f) => /^Support confirmed:\s*\d{4}-\d{2}-\d{2}/m.test(readFileSync(join(dir, f), 'utf8')));
  push('gp-support-confirmed', 'GitHub Support confirmed the purge in writing', confirmed.length ? pass(`recorded in docs/decisions/${confirmed[0]}`) : fail('no decision file has a line "Support confirmed: YYYY-MM-DD". Do not flip a repo public before it does.'));
  return rows;
}
