#!/usr/bin/env node
// Export a repo's issues, their comments and the label list as JSON files (issue #568, epic #190).
// Issues are the project state, so a copy outside GitHub is a backup.
//
// Usage: node scripts/backup/issues.mjs <target dir> [--repo owner/name]      (default repo Gnuminator/m365-board, the private issue board)
//
// Writes into <target dir>:
//   issues/<number>.json   { issue, comments }  one file per issue, pull requests skipped
//   labels.json            every label of the repo
//   COUNT.json             counts: issues, comments, labels, pull requests skipped, and the repo and time
// It pages by page number until an empty page (`gh api --paginate` can stop silently, so it is not used).
// It only reads, through the gh CLI. The token stays inside gh: it is never read, printed or written here.
// Note: issue text is written as it is. If someone pasted a secret into an issue, the export holds it too.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const MAX_PAGES = 1000; // 100000 items, far beyond this repo. A guard against an endless loop, and it fails loudly.

function ghApi(path) {
  const out = execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(out);
}

function allPages(gh, base) {
  const sep = base.includes('?') ? '&' : '?';
  const items = [];
  for (let page = 1; ; page++) {
    if (page > MAX_PAGES) throw new Error(`more than ${MAX_PAGES} pages for ${base}, refusing to continue`);
    const rows = gh(`${base}${sep}per_page=100&page=${page}`);
    if (!Array.isArray(rows)) throw new Error(`expected a list from ${base} page ${page}`);
    if (rows.length === 0) return items;
    items.push(...rows);
  }
}

export function exportIssues({ repo, target, gh = ghApi, now = () => new Date().toISOString() }) {
  if (!REPO.test(repo || '')) throw new Error(`repo must be owner/name, got ${JSON.stringify(repo)}`);
  if (!target) throw new Error('a target folder is required');
  const root = `repos/${repo}`;
  mkdirSync(join(target, 'issues'), { recursive: true });

  const everything = allPages(gh, `${root}/issues?state=all`);
  const seen = new Set();
  let skippedPrs = 0;
  let comments = 0;
  let issues = 0;
  for (const item of everything.sort((a, b) => a.number - b.number)) {
    if (item.pull_request) {
      skippedPrs++;
      continue;
    }
    if (seen.has(item.number)) continue; // a page shifted while we read: keep the first copy
    seen.add(item.number);
    const cs = item.comments > 0 ? allPages(gh, `${root}/issues/${item.number}/comments`) : [];
    writeFileSync(join(target, 'issues', `${item.number}.json`), JSON.stringify({ issue: item, comments: cs }, null, 2) + '\n');
    comments += cs.length;
    issues++;
  }

  const labels = allPages(gh, `${root}/labels`).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  writeFileSync(join(target, 'labels.json'), JSON.stringify(labels, null, 2) + '\n');

  const count = { repo, exportedAt: now(), issues, comments, labels: labels.length, pullRequestsSkipped: skippedPrs };
  writeFileSync(join(target, 'COUNT.json'), JSON.stringify(count, null, 2) + '\n');
  return count;
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const args = process.argv.slice(2);
  let repo = 'Gnuminator/m365-board';
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo') repo = args[++i];
    else pos.push(args[i]);
  }
  try {
    if (pos.length !== 1) throw new Error('usage: issues.mjs <target dir> [--repo owner/name]');
    const c = exportIssues({ repo, target: pos[0] });
    console.log(JSON.stringify(c));
  } catch (e) {
    console.error(`backup issues: ${e.message}`);
    process.exit(1);
  }
}
