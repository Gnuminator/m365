// Checks docs/decisions/: file names, unique and gapless numbers, and a Status line near the top.
// Two decisions once claimed the same number on the same day; this stops that. Run through
// tests/decisions-check.test.mjs, which `npm run preflight` and CI already execute.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// Numbers that are deliberately unused. 0015 is held for draft PR 275 (pin source status), which must
// rename its 0014 file to 0015. Remove 15 from this list when that PR merges. Add a number here only with a reason.
export const RESERVED = new Set([15]);

export const KNOWN_STATUSES = ["PROPOSED", "DECIDED", "DEFERRED", "SUPERSEDED"];

const NAME = /^(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
// The Status line must be within these many lines of the top, so it stays easy to find.
const STATUS_WITHIN = 8;

// files: [{ name, text }]. Returns a list of problem strings (empty when fine).
export function checkDecisions(files) {
  const problems = [];
  const byNumber = new Map();
  for (const { name, text } of files) {
    if (name === "TEMPLATE.md") continue;
    const m = NAME.exec(name);
    if (!m) {
      problems.push(`${name}: file name must look like NNNN-slug.md (lower case, hyphens)`);
      continue;
    }
    const num = Number(m[1]);
    if (!byNumber.has(num)) byNumber.set(num, []);
    byNumber.get(num).push(name);

    const head = text.split("\n").slice(0, STATUS_WITHIN);
    const line = head.find((l) => /^Status:/.test(l));
    if (!line) {
      problems.push(`${name}: no "Status:" line in the first ${STATUS_WITHIN} lines`);
    } else {
      const word = line.replace(/^Status:\s*/, "").split(/[\s:.,;(]/)[0];
      if (!KNOWN_STATUSES.includes(word)) {
        problems.push(`${name}: Status must start with one of ${KNOWN_STATUSES.join(", ")} (found "${word}")`);
      }
    }
  }
  for (const [num, names] of byNumber) {
    if (names.length > 1) problems.push(`number ${String(num).padStart(4, "0")} is used twice: ${names.join(", ")}`);
  }
  const max = Math.max(0, ...byNumber.keys());
  for (let n = 1; n <= max; n++) {
    if (!byNumber.has(n) && !RESERVED.has(n)) {
      problems.push(`number ${String(n).padStart(4, "0")} is missing (add the decision, or list it in RESERVED with a reason)`);
    }
  }
  return problems;
}

export function readDecisionsDir(dir) {
  return readdirSync(dir)
    .filter((n) => n.endsWith(".md"))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL("../docs/decisions", import.meta.url));
  const problems = checkDecisions(readDecisionsDir(dir));
  for (const p of problems) console.error(p);
  process.exit(problems.length ? 1 : 0);
}
