// Lists what is stuck on the board, read only:
//   idle-pr       an open PR with no activity for N hours (default 12)
//   stale-review  the newest "Review by ...: pass at <sha>" comment names a sha that is no longer the PR head
//   stale-claim   an issue labelled status:in-progress with no activity for stale_hours (default 3)
// Output is one line per finding, oldest first. Needs the gh CLI signed in. Writes nothing anywhere.
// Usage: node scripts/board/stuck.mjs [--idle-hours N] [--stale-hours N] [--json]
// Env: STUCK_REPO (default Gnuminator/m365).
//
// Notes and limits:
// - "Activity" is the item's updated_at from GitHub, so a label change or a bot comment counts as
//   activity. A PR kept alive only by bots will not show as idle (Assumption: that is rare).
// - stale_hours is 3 in the control issue #99 today. This script takes it as a flag, it does not read #99.
// - The review comment shape is in .github/pull_request_template.md. A "not yet" review is not stale, it
//   is a hand back, so only "pass at" comments are checked.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const REVIEW_PASS = /^Review by .+?: pass at ([0-9a-f]{7,40})\b/im;

const hoursBetween = (nowMs, iso) => Math.round(((nowMs - Date.parse(iso)) / 36e5) * 10) / 10;

// Pure. prs: open PR objects from the pulls API. issues: open issues with the label status:in-progress.
// commentsByNumber: { "<number>": [comment objects] } for PRs. now: ms since epoch.
export function findStuck({ prs, issues, commentsByNumber = {}, now, idleHours = 12, staleHours = 3 }) {
  const out = [];
  for (const pr of prs) {
    const comments = commentsByNumber[String(pr.number)] || [];
    const times = [pr.updated_at, ...comments.map((c) => c.created_at)].filter(Boolean);
    const last = times.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
    const idle = hoursBetween(now, last);
    if (idle >= idleHours) {
      out.push({ kind: "idle-pr", number: pr.number, ageHours: idle, detail: `${pr.draft ? "draft, " : ""}${pr.title}` });
    }
    const passes = comments
      .map((c) => ({ c, m: REVIEW_PASS.exec(c.body || "") }))
      .filter((x) => x.m)
      .sort((a, b) => Date.parse(b.c.created_at) - Date.parse(a.c.created_at));
    if (passes.length) {
      const sha = passes[0].m[1].toLowerCase();
      const head = (pr.head && pr.head.sha ? pr.head.sha : "").toLowerCase();
      if (head && !head.startsWith(sha) && !sha.startsWith(head)) {
        out.push({
          kind: "stale-review",
          number: pr.number,
          ageHours: hoursBetween(now, passes[0].c.created_at),
          detail: `pass at ${sha.slice(0, 8)}, head is ${head.slice(0, 8)}`,
        });
      }
    }
  }
  for (const issue of issues) {
    if (issue.pull_request) continue;
    // Epics and areas carry status:in-progress while open, that is not a claim on one session.
    if (/^(Epic|Area):/i.test(issue.title || "")) continue;
    const age = hoursBetween(now, issue.updated_at);
    if (age >= staleHours) {
      const who = (issue.assignees || []).map((a) => a.login).join(", ") || "no assignee";
      out.push({ kind: "stale-claim", number: issue.number, ageHours: age, detail: `${who}, ${issue.title}` });
    }
  }
  return out.sort((a, b) => b.ageHours - a.ageHours || a.number - b.number);
}

export function formatStuck(rows) {
  if (!rows.length) return "Nothing stuck.";
  return rows.map((r) => `${r.kind.padEnd(12)} #${String(r.number).padEnd(5)} ${String(r.ageHours).padStart(6)} h  ${r.detail}`).join("\n");
}

// gh api with every page. --slurp wraps the pages in one array, which is flattened here.
function ghList(path, repo) {
  const out = execFileSync("gh", ["api", `repos/${repo}/${path}`, "--paginate", "--slurp"], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
  return JSON.parse(out).flat();
}

export function collect(repo, ghImpl = ghList) {
  const prs = ghImpl("pulls?state=open&per_page=100", repo);
  const issues = ghImpl("issues?state=open&labels=status:in-progress&per_page=100", repo);
  const commentsByNumber = {};
  for (const pr of prs) commentsByNumber[String(pr.number)] = ghImpl(`issues/${pr.number}/comments?per_page=100`, repo);
  return { prs, issues, commentsByNumber };
}

function main(argv) {
  let idleHours = 12;
  let staleHours = 3;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--idle-hours") idleHours = Number(argv[++i]);
    else if (argv[i] === "--stale-hours") staleHours = Number(argv[++i]);
    else if (argv[i] === "--json") json = true;
    else {
      console.error(`unknown argument: ${argv[i]}`);
      process.exit(2);
    }
  }
  if (![idleHours, staleHours].every((n) => Number.isFinite(n) && n > 0)) {
    console.error("--idle-hours and --stale-hours must be positive numbers");
    process.exit(2);
  }
  const repo = process.env.STUCK_REPO || "Gnuminator/m365";
  let data;
  try {
    data = collect(repo);
  } catch (err) {
    console.error(`could not read the board with gh: ${err.message.split("\n")[0]}`);
    process.exit(1);
  }
  const rows = findStuck({ ...data, now: Date.now(), idleHours, staleHours });
  console.log(json ? JSON.stringify(rows, null, 2) : formatStuck(rows));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
