#!/usr/bin/env node
// Start-of-audit gate: refuse to audit a batch the current session or person helped write (issue #450, area #311, epic #119).
// The rule is in docs/design/audit-procedure.md section 1: the auditor is a different session or person than every author of the batch.
//
// Usage: node scripts/kb/audit-start.mjs <batch> [--session <id>] [--login <github login>] [--kb <folder>]
//   <batch>  records written type/id (fact/x, knowledge/x, change-event/x, source-pin/x), separated by spaces or commas,
//            or @<file> with one record per line (blank lines and lines starting with # are skipped).
//   --session  the current session id. Without it, CLAUDE_CODE_SESSION_ID and CLAUDE_CODE_REMOTE_SESSION_ID are used.
//   --login    the current GitHub login. Without it, `gh api user --jq .login` is asked. If that fails the login check
//              is skipped and the report says so (the session check still runs).
//   --kb       the knowledge base folder, default content/kb. A record is found in <kb>/<folder>/<id>.json or <kb>/samples/<folder>/<id>.json.
//
// Where authors come from, per record:
//   1. the record itself: `authors[].ref` (knowledge records), `extracted.by` (facts);
//   2. git history of the record file, merge commits left out: author name, author email, and the full commit message
//      (which carries the `Claude-Session:` trailer of agent commits).
// A conflict is when the current session id appears in an author ref or commit message, or the current login equals a git author
// name, an email name or a noreply login, or appears as a word in an author ref.
//
// Exit 0: no conflict, start the audit. Exit 1: conflict, stop and leave the batch to someone else.
// Exit 2: the check could not run (no batch, unknown record, no identity at all). Never treated as a pass.
// Not read here: record contents beyond the author fields. Limit: agent commits are authored as "Claude", so git alone cannot tell
// two agent sessions apart. The session id in the record field and in the commit trailer is what catches the same session.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FOLDERS = { fact: 'facts', knowledge: 'knowledge', 'change-event': 'events', 'source-pin': 'pins' };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MIN_ID = 8; // a shorter session id would match too much text

export function parseBatch(args, readFile = (p) => readFileSync(p, 'utf8')) {
  const out = [];
  for (const a of args) {
    const parts = a.startsWith('@')
      ? readFile(a.slice(1)).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
      : a.split(',').map((s) => s.trim()).filter(Boolean);
    out.push(...parts);
  }
  return [...new Set(out)];
}

export function recordFile(ref, kb) {
  const m = /^([a-z-]+)\/(.+)$/.exec(ref);
  if (!m || !FOLDERS[m[1]] || !SLUG.test(m[2])) return null;
  for (const base of [join(kb, FOLDERS[m[1]]), join(kb, 'samples', FOLDERS[m[1]])]) {
    const p = join(base, `${m[2]}.json`);
    if (existsSync(p)) return p;
  }
  return null;
}

// Author strings written in the record itself.
export function fieldAuthors(rec) {
  const out = [];
  if (Array.isArray(rec.authors)) {
    for (const a of rec.authors) if (a && typeof a.ref === 'string') out.push({ source: 'authors field', text: a.ref });
  }
  if (rec.extracted && typeof rec.extracted.by === 'string') out.push({ source: 'extracted.by field', text: rec.extracted.by });
  return out;
}

// Ids to look for. A session may be written as session_X or cse_X in different places: the part after the prefix is the same.
export function identities(sessionIds) {
  const set = new Set();
  for (const raw of sessionIds) {
    const id = String(raw || '').trim().toLowerCase();
    if (id.length < MIN_ID) continue;
    set.add(id);
    const core = id.replace(/^(session_|cse_)/, '');
    if (core.length >= MIN_ID) set.add(core);
  }
  return [...set];
}

function hasWord(text, word) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Za-z0-9_-])${esc}($|[^A-Za-z0-9_-])`, 'i').test(text);
}

export function conflictsFor(ref, fieldList, commits, who) {
  const found = [];
  const ids = identities(who.sessions);
  const login = who.login ? who.login.toLowerCase() : null;
  for (const f of fieldList) {
    const text = f.text.toLowerCase();
    if (ids.some((id) => text.includes(id))) found.push({ record: ref, source: f.source, author: f.text, why: 'same session id' });
    else if (login && hasWord(f.text, login)) found.push({ record: ref, source: f.source, author: f.text, why: 'same login' });
  }
  for (const c of commits) {
    const label = `${c.name} <${c.email}>`;
    const body = String(c.body || '').toLowerCase();
    if (ids.some((id) => body.includes(id))) found.push({ record: ref, source: 'git history', author: label, why: 'same session id in commit message' });
    else if (login) {
      const local = String(c.email).toLowerCase().split('@')[0].replace(/^\d+\+/, '');
      if (c.name.toLowerCase() === login || local === login) found.push({ record: ref, source: 'git history', author: label, why: 'same login' });
    }
  }
  return found;
}

export function gitHistory(file, run = defaultGit) {
  const raw = run(['log', '--no-merges', '--format=%an%x1f%ae%x1f%B%x1e', '--', file]);
  return raw.split('\x1e').map((s) => s.replace(/^\n/, '')).filter((s) => s.trim()).map((s) => {
    const [name, email, ...rest] = s.split('\x1f');
    return { name: name.trim(), email: (email || '').trim(), body: rest.join('\x1f') };
  });
}

function defaultGit(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function defaultLogin() {
  try {
    return execFileSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }).trim() || null;
  } catch {
    return null;
  }
}

// deps: { readFile, git(args) -> text }. who: { sessions: [ids], login }. Returns { code, report }.
export function auditStart(batch, who, kb, deps = {}) {
  const git = deps.git || defaultGit;
  const readFile = deps.readFile || ((p) => readFileSync(p, 'utf8'));
  if (batch.length === 0) return { code: 2, report: { ok: false, problem: 'no records given' } };
  if (identities(who.sessions).length === 0 && !who.login) {
    return { code: 2, report: { ok: false, problem: 'no identity: give --session (at least 8 characters) or --login' } };
  }
  const conflicts = [];
  const checked = [];
  for (const ref of batch) {
    const file = recordFile(ref, kb);
    if (!file) return { code: 2, report: { ok: false, problem: `unknown record ${ref}` } };
    let rec;
    try {
      rec = JSON.parse(readFile(file));
    } catch (e) {
      return { code: 2, report: { ok: false, problem: `cannot read ${file}: ${e.message}` } };
    }
    let commits;
    try {
      commits = gitHistory(file, git);
    } catch (e) {
      return { code: 2, report: { ok: false, problem: `cannot read git history of ${file}: ${String(e.message).split('\n')[0]}` } };
    }
    conflicts.push(...conflictsFor(ref, fieldAuthors(rec), commits, who));
    checked.push({ record: ref, file, fieldAuthors: fieldAuthors(rec).length, commits: commits.length });
  }
  const warnings = who.login ? [] : ['login unknown: only the session check ran'];
  return {
    code: conflicts.length ? 1 : 0,
    report: { ok: conflicts.length === 0, checked, conflicts, warnings },
  };
}

function main(argv) {
  const args = [];
  let session = null;
  let login = null;
  let kb = 'content/kb';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--session' && argv[i + 1]) session = argv[++i];
    else if (argv[i] === '--login' && argv[i + 1]) login = argv[++i];
    else if (argv[i] === '--kb' && argv[i + 1]) kb = argv[++i];
    else if (argv[i].startsWith('--')) {
      console.error('usage: node scripts/kb/audit-start.mjs <batch> [--session <id>] [--login <login>] [--kb <folder>]');
      return 2;
    } else args.push(argv[i]);
  }
  let batch;
  try {
    batch = parseBatch(args);
  } catch (e) {
    console.error(`cannot read the batch file: ${e.message}`);
    return 2;
  }
  const sessions = session ? [session] : [process.env.CLAUDE_CODE_SESSION_ID, process.env.CLAUDE_CODE_REMOTE_SESSION_ID];
  const { code, report } = auditStart(batch, { sessions, login: login || defaultLogin() }, kb);
  console.log(JSON.stringify(report, null, 2));
  if (code === 1) console.error('STOP: you helped write this batch. Leave it for another session or person.');
  return code;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main(process.argv.slice(2)));
}
