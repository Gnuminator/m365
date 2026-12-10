// Turns one autopilot run report comment into JSON. Read only, writes nothing.
// The shape it reads is the one in docs/autopilot/README.md section "Run report", see docs/run-report-format.md.
// Usage: node scripts/board/parse-report.mjs < comment.txt     (prints JSON, exit 1 with a clear message if malformed)
//        node scripts/board/parse-report.mjs comment.txt
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const FINDING_KINDS = ["routine", "discovery", "contradiction", "question", "risk"];
export const RESULTS = ["done", "partial", "blocked", "abandoned"];

export class ReportError extends Error {}

const fail = (msg) => {
  throw new ReportError(msg);
};

// "#275" or "275" gives 275, "none" or "-" gives null, anything else is an error.
function toNumber(raw, field) {
  if (raw === undefined) return null;
  const v = raw.trim();
  if (v === "" || /^(none|n\/a|-)$/i.test(v)) return null;
  const m = /^#?(\d+)$/.exec(v);
  if (!m) fail(`${field} must be a number like #12, got "${v}"`);
  return Number(m[1]);
}

// A header line holds "key: value" pairs separated by two or more spaces.
function pairs(line) {
  const out = {};
  for (const part of line.trim().split(/\s{2,}/)) {
    const m = /^([a-z][a-z ]*?):\s*(.*)$/i.exec(part);
    if (m) out[m[1].toLowerCase()] = m[2].trim();
  }
  return out;
}

// Pure. body: the text of one comment. Returns a plain object or throws ReportError.
export function parseReport(body) {
  if (typeof body !== "string") fail("report must be text");
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const first = lines.findIndex((l) => l.trim() !== "");
  if (first < 0 || !/^## Run report\s*$/.test(lines[first])) fail('report must start with the heading "## Run report"');

  const header = {};
  let i = first + 1;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (/^findings:/i.test(line)) break;
    if (/^---\s*$/.test(line)) break;
    Object.assign(header, pairs(line));
  }
  if (i >= lines.length || !/^findings:/i.test(lines[i])) fail('report has no "findings:" line (write "findings: none" if there are none)');

  for (const k of ["session", "task", "result"]) if (!header[k]) fail(`report is missing "${k}:"`);
  const result = header.result.toLowerCase();
  if (!RESULTS.includes(result)) fail(`result must be one of ${RESULTS.join(", ")}, got "${header.result}"`);
  const task = toNumber(header.task, "task");
  if (task === null) fail('report is missing "task:" number');

  const rest = lines[i].replace(/^findings:/i, "").trim();
  const findings = [];
  if (rest !== "") {
    if (!/^none\.?$/i.test(rest)) fail(`"findings:" must be "none" or be followed by a list, got "${rest}"`);
  } else {
    let cur = null;
    for (i += 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^---\s*$/.test(line)) break;
      if (line.trim() === "") continue;
      const start = /^-\s+kind:\s*(.*)$/.exec(line);
      if (start) {
        cur = { kind: start[1].trim().toLowerCase(), text: null, evidence: null, proposed: null, _last: null };
        findings.push(cur);
        continue;
      }
      const field = /^\s+(text|evidence|proposed):\s*(.*)$/.exec(line);
      if (field && cur) {
        cur[field[1]] = field[2].trim();
        cur._last = field[1];
        continue;
      }
      if (cur && cur._last && /^\s+\S/.test(line)) {
        cur[cur._last] += ` ${line.trim()}`;
        continue;
      }
      fail(`cannot read this line in the findings list: "${line.trim()}"`);
    }
    if (!findings.length) fail('"findings:" has no entries (write "findings: none" if there are none)');
  }

  findings.forEach((f, n) => {
    if (!FINDING_KINDS.includes(f.kind)) fail(`finding ${n + 1}: kind must be one of ${FINDING_KINDS.join(", ")}, got "${f.kind}"`);
    if (!f.text) fail(`finding ${n + 1}: missing "text:"`);
    delete f._last;
  });

  const lines_ = header["changed lines"];
  const changedLines = lines_ === undefined ? null : /^\d+$/.test(lines_) ? Number(lines_) : null;
  const minutes = header.minutes === undefined ? null : /^\d+$/.test(header.minutes) ? Number(header.minutes) : null;
  return {
    session: header.session,
    task,
    result,
    started: header.started || null,
    ended: header.ended || null,
    minutes,
    pr: toNumber(header.pr, "pr"),
    changedLines,
    changedLinesRaw: lines_ === undefined ? null : lines_,
    findings,
  };
}

// Same, but never throws: { ok: true, report } or { ok: false, error }.
export function tryParseReport(body) {
  try {
    return { ok: true, report: parseReport(body) };
  } catch (err) {
    if (err instanceof ReportError) return { ok: false, error: err.message };
    throw err;
  }
}

function main(argv) {
  const text = readFileSync(argv[0] ?? 0, "utf8");
  const r = tryParseReport(text);
  if (!r.ok) {
    console.error(`malformed run report: ${r.error}`);
    process.exit(1);
  }
  console.log(JSON.stringify(r.report, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
