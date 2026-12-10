// Board lint: reads open issues and reports shape problems, so the board stays honest between planner ticks.
// Read only. Needs the gh CLI to be signed in. Usage: node scripts/board/lint.mjs
// Prints one line per problem ("#N rule: text") and exits 1 if there is any. Standard library only.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = process.env.BOARD_REPO || "Gnuminator/m365-board";

const names = (issue) => issue.labels.map((l) => (typeof l === "string" ? l : l.name));

// Issue numbers listed under the "Depends on" heading of an issue body. "none" gives an empty list.
export function dependsOn(body = "") {
  // Two or three hashes: hand written bodies use "##", the issue forms (PR 656) render "###".
  const m = /^#{2,3}\s+Depends on\s*\n([\s\S]*?)(?=^#{2,3}\s|\n---\s*$|(?![\s\S]))/m.exec(body);
  if (!m) return [];
  return [...m[1].matchAll(/#(\d+)/g)].map((x) => Number(x[1]));
}

// issues: open issues only (no pull requests). Returns [{ number, rule, text }].
export function lintIssues(issues) {
  const open = new Set(issues.map((i) => i.number));
  const problems = [];
  const add = (issue, rule, text) => problems.push({ number: issue.number, rule, text });

  for (const issue of issues) {
    const labels = names(issue);
    // Issues labelled `idea` carry no status label on purpose (issue 381), so they are skipped.
    if (labels.includes("idea")) continue;
    // The autopilot work plan is a bookkeeping issue owned by the planner, which edits its labels (issue 672).
    if (issue.title === "Autopilot work plan") continue;
    // The Actions minutes cache (issue 745, decision 0025) is the same kind of bookkeeping issue. Labelling it as a task would let a worker pick it up.
    // Exact title and number, so another issue cannot escape lint by borrowing the words.
    if (issue.number === 745 && issue.title === "Actions minutes cache (temporary, edited by the planner)") continue;

    const status = labels.filter((n) => n.startsWith("status:"));
    if (status.length !== 1) add(issue, "one-status", `needs exactly one status label, has ${status.length}`);

    const area = labels.filter((n) => n.startsWith("area:"));
    if (area.length !== 1) add(issue, "one-area", `needs exactly one area label, has ${area.length}`);

    const openDeps = dependsOn(issue.body).filter((n) => open.has(n));
    const blocked = labels.includes("blocked");
    if (openDeps.length > 0 && !blocked) {
      add(issue, "blocked-flag", `depends on open ${openDeps.map((n) => "#" + n).join(", ")} but is not labelled blocked`);
    }
    if (openDeps.length === 0 && blocked) {
      add(issue, "blocked-flag", "labelled blocked but no issue under Depends on is open");
    }

    if (/^Task:/i.test(issue.title)) {
      // Hand written: a "Part of ... epic #N" line. Issue form: a "### Part of" heading with the text below it.
      const body = issue.body || "";
      if (!/^Part of\b.*\bepic #\d+/m.test(body) && !/^#{2,3}\s+Part of\s*\n+[^\n]*\bepic #\d+/m.test(body)) {
        add(issue, "part-of", 'task has no "Part of ... epic #N" line');
      }
      if (labels.includes("size:L")) add(issue, "no-size-l", "task is size:L, split it");
    }

    if (labels.includes("needs-owner") && !/^.*\bRecommendation\b/m.test(issue.body || "")) {
      add(issue, "recommendation", "needs-owner but the body has no Recommendation line");
    }
  }
  return problems.sort((a, b) => a.number - b.number);
}

function fetchOpenIssues() {
  const all = [];
  for (let page = 1; ; page++) {
    const out = execFileSync(
      "gh",
      ["api", `repos/${REPO}/issues?state=open&per_page=100&page=${page}`],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    const batch = JSON.parse(out);
    all.push(...batch.filter((i) => !i.pull_request));
    if (batch.length < 100) break;
  }
  return all;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const issues = fetchOpenIssues();
  const problems = lintIssues(issues);
  for (const p of problems) console.log(`#${p.number} ${p.rule}: ${p.text}`);
  console.log(`${issues.length} open issues checked, ${problems.length} problems`);
  process.exit(problems.length ? 1 : 0);
}
