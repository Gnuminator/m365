#!/usr/bin/env node
// Extractor: AADSTS error code table (task #437, area #116, epic #110).
//
// Reads the page "reference-error-codes.md" of a pinned Microsoft Entra docs mirror and writes one
// candidate per AADSTS code (entity error-code) with the description and the source line.
// Rules: docs/design/extractor-contract.md. No network, no packages, no clock reads except the run
// id and the extracted.on date, which the caller gives.
//
// Pin scope: the pin must hold the file in its pathScope, else exit 2 (contract section 6). At the
// time of writing, pin entra-docs-670712f0 lists only conditional-access and devices, so the real
// page (docs/identity-platform/reference-error-codes.md) needs the pin's pathScope widened first.
// This extractor never edits a pin.
//
// Count check (the task's Done when): the summary counts the table rows, and
// candidates + dropped + duplicateRows must equal tableRows, or the run exits 1.
//
// Usage:
//   node scripts/kb/extractors/aadsts.mjs --pin ID --glob PATH --mirror DIR --today YYYY-MM-DD \
//        [--pins content/kb/pins] [--out staging] [--run-time YYYYMMDDTHHMMSSZ]

import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultScopeDir, effectiveScope } from "../pin-scope.mjs";

export const VERSION = "aadsts.mjs v1";
const CAPS = { subject: 120, statement: 300, meaning: 300, file: 20 * 1024 };
// Words that make a string look like an instruction to an agent. A candidate holding one is dropped and counted.
const MIXED_OUTPUT = /\b(ignore (all |any |the )?(previous|prior|above)|disregard|system prompt|run the following)\b|```/i;
const HEADING = /^##\s+AADSTS error codes\s*$/;

const sha256 = (s) => createHash("sha256").update(s).digest("hex");

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}
export const toJson = (v) => JSON.stringify(sortKeys(v), null, 2) + "\n";

/** A plain relative path or glob: no "..", no leading slash, no backslash, "*" only inside the last segment. */
export function plainGlob(g) {
  if (!g || g.startsWith("/") || g.includes("\\") || g.split("/").some((s) => s === ".." || s === "." || s === "")) return false;
  const segs = g.split("/");
  return segs.slice(0, -1).every((s) => !s.includes("*"));
}

const inScope = (path, scope) => scope.some((s) => path === s || path.startsWith(s.replace(/\/+$/, "") + "/"));

/** Files of the mirror that match the glob, sorted. Skips symlinks (contract rule 2.3). */
export function matchFiles(mirror, glob) {
  const segs = glob.split("/");
  const last = segs.pop();
  const dir = join(mirror, ...segs);
  if (!existsSync(dir)) return [];
  const re = new RegExp("^" + last.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
  return readdirSync(dir).filter((n) => re.test(n)).sort()
    .map((n) => [...segs, n].join("/"))
    .filter((p) => lstatSync(join(mirror, p)).isFile());
}

/** Table rows of the AADSTS section, with 1 based line numbers. Pure. */
export function readTable(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => HEADING.test(l));
  if (start < 0) return { found: false, rows: [], errors: [] };
  const rows = [];
  const errors = [];
  let seenHeader = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{1,6}\s/.test(line)) break;
    if (!line.startsWith("|")) continue;
    const cells = line.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
    if (!seenHeader) { seenHeader = true; continue; } // header row
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // separator row
    rows.push({ line: i + 1, cells, raw: line });
  }
  return { found: true, rows, errors };
}

/** Build the candidate for one row, or {dropped: reason}. */
export function candidate(row, ctx) {
  const [code, ...rest] = row.cells;
  if (row.cells.length !== 2 || !/^AADSTS\d{3,8}$/.test(code)) return { error: "row is not 'code | description'" };
  const meaning = rest[0];
  if (!meaning) return { dropped: "empty-description" };
  const statement = `The pinned Microsoft Entra page lists the error code ${code} with a description.`;
  const record = {
    schema: "fact/1",
    type: "fact",
    id: `aadsts-${code.slice(6)}`,
    entity: "error-code",
    subject: code,
    services: ["entra"],
    statement,
    data: { code, meaning },
    source: {
      pin: ctx.pin.id,
      path: ctx.path,
      lines: `${row.line}`,
      url: `https://github.com/${ctx.pin.repo}/blob/${ctx.pin.commit}/${ctx.path}#L${row.line}`,
      changes: "quoted",
    },
    sourceHash: sha256(row.raw),
    extracted: { method: "script", by: VERSION, on: ctx.today },
    status: "extracted",
    created: ctx.today,
    updated: ctx.today,
  };
  if (MIXED_OUTPUT.test(meaning)) return { dropped: "mixed-output" };
  if (meaning.length > CAPS.meaning) return { dropped: "meaning-over-cap" };
  if (statement.length > CAPS.statement || code.length > CAPS.subject) return { dropped: "over-cap" };
  if (toJson(record).length > CAPS.file) return { dropped: "file-over-cap" };
  return { record };
}

/** The whole run on text already read. Pure. */
export function extract(text, ctx) {
  const table = readTable(text);
  const candidates = [];
  const dropped = [];
  const errors = [];
  let duplicateRows = 0;
  const seen = new Set();
  if (!table.found) errors.push({ path: ctx.path, message: "section '## AADSTS error codes' not found" });
  for (const row of table.rows) {
    const r = candidate(row, ctx);
    const where = `${ctx.path}#L${row.line}`;
    if (r.error) { errors.push({ path: where, message: r.error }); continue; }
    const code = row.cells[0];
    if (seen.has(code)) {
      // The page can list one code twice. The first row is the candidate, later rows are counted, never merged.
      duplicateRows++;
      dropped.push({ path: where, reason: "duplicate-code" });
      continue;
    }
    seen.add(code);
    if (r.record) candidates.push(r.record);
    else dropped.push({ path: where, reason: r.dropped });
  }
  const tableRows = table.rows.length;
  const dupes = dropped.filter((d) => d.reason === "duplicate-code").length;
  const accounted = candidates.length + dropped.length + errors.filter((e) => e.path.includes("#L")).length;
  if (table.found && accounted !== tableRows) errors.push({ path: ctx.path, message: `count check failed: ${accounted} accounted for, ${tableRows} rows` });
  return { candidates, dropped, errors, counts: { tableRows, uniqueCodes: seen.size, duplicateRows: dupes } };
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith("--") || argv[i + 1] === undefined) throw new Error(`bad argument ${argv[i]}`);
    out[argv[i].slice(2)] = argv[i + 1];
  }
  return out;
}

export function main(argv) {
  let args;
  try { args = parseArgs(argv); } catch (e) { console.error(e.message); return 2; }
  for (const k of ["pin", "glob", "mirror", "today"]) if (!args[k]) { console.error(`missing --${k}`); return 2; }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(args.pin)) { console.error("bad pin id"); return 2; }
  if (!plainGlob(args.glob)) { console.error("glob is not a plain relative path"); return 2; }
  const pinFile = join(args.pins || "content/kb/pins", `${args.pin}.json`);
  if (!existsSync(pinFile)) { console.error(`unknown pin ${args.pin}`); return 2; }
  const pin = JSON.parse(readFileSync(pinFile, "utf8"));
  pin.pathScope = effectiveScope(pin, defaultScopeDir(args.pins || "content/kb/pins"));
  if (pin.licenceCheck === "not-yet-known") { console.error("pin licence is not-yet-known"); return 2; }
  const files = matchFiles(args.mirror, args.glob);
  const outside = files.filter((p) => !inScope(p, pin.pathScope || []));
  if (outside.length || (!files.length && !inScope(args.glob.replace(/\*.*$/, ""), pin.pathScope || []))) {
    console.error("glob is outside the pin's pathScope");
    return 2;
  }
  const started = new Date().toISOString();
  const runTime = args["run-time"] || started.replace(/[-:]/g, "").replace(/\.\d+/, "");
  const run = `aadsts-${args.pin}-${runTime}`;
  const outDir = join(args.out || "staging", run);
  mkdirSync(join(outDir, "candidates"), { recursive: true });
  const all = { candidates: [], dropped: [], errors: [], counts: { tableRows: 0, uniqueCodes: 0, duplicateRows: 0 } };
  const skipped = [];
  const ids = new Set();
  for (const path of files) {
    const r = extract(readFileSync(join(args.mirror, path), "utf8"), { pin, path, today: args.today });
    if (!r.counts.tableRows && r.errors.length) skipped.push({ path, reason: "no-match-for-this-extractor" });
    for (const c of r.candidates) {
      if (ids.has(c.id)) { all.errors.push({ path, message: `two candidates share the id ${c.id}` }); continue; }
      ids.add(c.id);
      all.candidates.push(c);
    }
    all.dropped.push(...r.dropped);
    all.errors.push(...r.errors);
    for (const k of Object.keys(all.counts)) all.counts[k] += r.counts[k];
  }
  for (const c of all.candidates) writeFileSync(join(outDir, "candidates", `${c.id}.json`), toJson(c));
  const exit = all.errors.length ? 1 : 0;
  writeFileSync(join(outDir, "summary.json"), toJson({
    extractor: VERSION, pin: args.pin, glob: args.glob, run, started, ended: new Date().toISOString(),
    filesMatched: files.length, filesRead: files.length - skipped.length, filesSkipped: skipped,
    candidates: all.candidates.length, dropped: all.dropped,
    droppedMixedOutput: all.dropped.filter((d) => d.reason === "mixed-output").length,
    errors: all.errors, counts: all.counts, exit,
  }));
  console.log(`${run}: ${all.candidates.length} candidates, ${all.dropped.length} dropped, ${all.errors.length} errors`);
  console.log(JSON.stringify(all.counts));
  return exit;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
