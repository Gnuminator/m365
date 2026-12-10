#!/usr/bin/env node
// Extractor: Microsoft Graph OpenAPI metadata, properties and enums (task #435, area #115, epic #110).
//
// Reads one pinned file, openapi/v1.0/openapi.yaml of microsoftgraph/msgraph-metadata (pin
// msgraph-metadata-060cc9c1), and writes one candidate per property of every schema that the
// listed paths use. Rules: docs/design/extractor-contract.md. No network, no packages, no clock
// reads except the run id and the extracted.on date, which the caller gives.
//
// Choice recorded (the task asks for it): this is a Node port of the layout scanner in
// scripts/kb/extract_graph.py, not a wrapper. The Python script finds operations and a fixed
// list of enums, but never reads properties, so a wrapper would not give the new output. The
// Python script stays as it is and keeps feeding the existing graph-* facts.
//
// The file is 45 MB and generated, so it is read with a line scanner that only knows its layout
// (2 space indents for paths, 4 for schemas). If the layout changes, a schema is not found and
// the run says so in summary.json. It never guesses.
//
// Usage:
//   node scripts/kb/extractors/graph-openapi.mjs --openapi PATH --commit SHA --today YYYY-MM-DD \
//        [--out staging] [--run-time YYYYMMDDTHHMMSSZ]

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const VERSION = "graph-openapi.mjs v1";
export const PIN = "msgraph-metadata-060cc9c1";
export const REPO_PATH = "openapi/v1.0/openapi.yaml";

// The path list (decision 0006): Conditional Access and device compliance.
export const PATH_LIST = [
  /^\/identity\/conditionalAccess(\/.*)?$/,
  /^\/deviceManagement\/deviceCompliancePolicies(\/.*)?$/,
];

const SCHEMA_PREFIX = "microsoft.graph.";
const CAPS = { subject: 120, statement: 300, file: 20 * 1024 };
// Words that make a string look like an instruction to an agent. A candidate holding one is dropped and counted.
const MIXED_OUTPUT = /\b(ignore (all |any |the )?(previous|prior|above)|disregard|you must|you should|system prompt|run the following|execute)\b|```/i;

const indentOf = (line) => line.length - line.trimStart().length;
const unquote = (s) => s.trim().replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1");
const refName = (ref) => {
  const m = /#\/components\/(?:schemas|responses)\/microsoft\.graph\.([A-Za-z0-9_.]+)/.exec(ref);
  return m ? m[1] : null;
};

/** Index of the file: line numbers (1 based) where each path item and each schema starts and ends. */
export function indexFile(lines) {
  const paths = []; // {path, first, last}
  const schemas = new Map(); // name -> {first, last}
  let section = null;
  let inSchemas = false;
  let cur = null;
  const close = (list, n) => {
    if (cur) cur.last = n - 1;
    cur = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const n = i + 1;
    if (line.startsWith("paths:")) { section = "paths"; continue; }
    if (line.startsWith("components:")) { close(null, n); section = "components"; continue; }
    if (line && !line.startsWith(" ")) { close(null, n); section = null; continue; }
    if (section === "paths") {
      const m = /^ {2}['"]?(\/[^'"\s]*)['"]?:\s*$/.exec(line);
      if (m) { close(null, n); cur = { path: m[1], first: n, last: n }; paths.push(cur); }
    } else if (section === "components") {
      if (/^ {2}\S/.test(line)) {
        close(null, n);
        inSchemas = line.trim() === "schemas:";
        continue;
      }
      if (!inSchemas) continue;
      const m = /^ {4}microsoft\.graph\.([A-Za-z0-9_.]+):\s*$/.exec(line);
      if (m) {
        close(null, n);
        cur = { first: n, last: n };
        if (!schemas.has(m[1])) schemas.set(m[1], cur);
        else cur = null;
      }
    }
  }
  close(null, lines.length + 1);
  return { paths, schemas };
}

/** Schema names used by the paths in the list: direct schema refs and refs to collection responses. */
export function schemasForPaths(lines, index, pathList) {
  const names = new Set();
  const matched = [];
  for (const item of index.paths) {
    if (!pathList.some((re) => re.test(item.path)) || item.path.includes("$count")) continue;
    matched.push(item.path);
    for (let n = item.first; n <= item.last; n++) {
      const m = /\$ref: '#\/components\/(schemas|responses)\/microsoft\.graph\.([A-Za-z0-9_.]+)'/.exec(lines[n - 1]);
      if (!m) continue;
      let name = m[2];
      if (m[1] === "responses") {
        if (!name.endsWith("CollectionResponse")) continue;
        name = name.slice(0, -"CollectionResponse".length);
      }
      if (index.schemas.has(name)) names.add(name);
    }
  }
  return { names: [...names].sort(), matchedPaths: matched };
}

/** Enum values of a schema that is an enum, or null. */
export function enumValues(lines, index, name) {
  const loc = index.schemas.get(name);
  if (!loc) return null;
  const values = [];
  let inEnum = false;
  for (let n = loc.first + 1; n <= loc.last; n++) {
    const line = lines[n - 1];
    if (/^ {6}enum:\s*$/.test(line)) { inEnum = true; continue; }
    if (inEnum) {
      const m = /^ {8}- (.+?)\s*$/.exec(line);
      if (m) { values.push(unquote(m[1])); continue; }
      inEnum = false;
    }
  }
  return values.length ? values : null;
}

/** Parent schema names of an allOf schema (the $ref entries before the object part). */
export function parents(lines, loc) {
  const out = [];
  for (let n = loc.first + 1; n <= loc.last; n++) {
    const m = /^ {8}- \$ref: '#\/components\/schemas\/microsoft\.graph\.([A-Za-z0-9_.]+)'/.exec(lines[n - 1]);
    if (m) out.push(m[1]);
    if (/^ {8}- title:/.test(lines[n - 1])) break;
  }
  return out;
}

/** The properties of one schema. Returns [{name, line, last, ...facts}] in file order. */
export function schemaProperties(lines, index, name) {
  const loc = index.schemas.get(name);
  if (!loc) return null;
  // allOf form: properties: at 10 spaces, names at 12. Plain form: properties: at 6, names at 8.
  let base = null;
  let start = null;
  for (let n = loc.first + 1; n <= loc.last; n++) {
    if (/^ {10}properties:\s*$/.test(lines[n - 1])) { base = 12; start = n; break; }
    if (/^ {6}properties:\s*$/.test(lines[n - 1])) { base = 8; start = n; break; }
  }
  if (base === null) return [];
  const props = [];
  let cur = null;
  for (let n = start + 1; n <= loc.last; n++) {
    const line = lines[n - 1];
    if (line.trim() === "") continue;
    const ind = indentOf(line);
    if (ind < base) break;
    if (ind === base) {
      const m = /^\s*(['"]?)([^'":\s]+)\1:\s*$/.exec(line);
      if (!m) break;
      cur = { name: m[2], first: n, last: n, body: [] };
      props.push(cur);
      continue;
    }
    cur.body.push({ ind: ind - base, text: line.trim() });
    cur.last = n;
  }
  return props
    .filter((p) => p.name !== "@odata.type")
    .map((p) => readProperty(lines, index, p));
}

function readProperty(lines, index, p) {
  const out = { name: p.name, first: p.first, last: p.last, type: null, format: null, nullable: false, deprecated: false,
    removalDate: null, deprecatedDate: null, ref: null, itemsRef: null, itemsType: null, enum: null, navigation: false };
  let inEnum = false;
  let inDepr = false;
  for (const { ind, text } of p.body) {
    if (ind === 2) {
      inEnum = false;
      inDepr = false;
      let m;
      if ((m = /^type: (\w+)$/.exec(text))) out.type = m[1];
      else if ((m = /^format: (\S+)$/.exec(text))) out.format = m[1];
      else if (text === "nullable: true") out.nullable = true;
      else if (text === "deprecated: true") out.deprecated = true;
      else if (text === "x-ms-navigationProperty: true") out.navigation = true;
      else if (text === "enum:") { inEnum = true; out.enum = []; }
      else if (text === "x-ms-deprecation:") inDepr = true;
      else if ((m = /^\$ref: '(.+)'$/.exec(text))) out.ref = refName(m[1]);
    } else if (inEnum && ind === 4 && text.startsWith("- ")) {
      out.enum.push(unquote(text.slice(2)));
    } else if (inDepr && ind === 4) {
      let m;
      if ((m = /^removalDate: (.+)$/.exec(text))) out.removalDate = unquote(m[1]);
      else if ((m = /^date: (.+)$/.exec(text))) out.deprecatedDate = unquote(m[1]);
    } else if (ind === 4 || ind === 6) {
      let m;
      // anyOf: [- $ref: X, - type: object, nullable: true]  and  items: $ref / type
      if ((m = /^- \$ref: '(.+)'$/.exec(text)) && ind === 4) out.ref = out.ref || refName(m[1]);
      else if (text === "nullable: true" && ind === 6) out.nullable = true;
      else if (ind === 4 && (m = /^\$ref: '(.+)'$/.exec(text))) out.itemsRef = refName(m[1]);
      else if (ind === 4 && (m = /^type: (\w+)$/.exec(text)) && out.type === "array") out.itemsType = m[1];
    }
  }
  if (out.type === null && out.ref) out.type = "object";
  // A property that points at an enum schema takes the values of that schema.
  const target = out.ref || out.itemsRef;
  if (!out.enum && target) {
    const values = enumValues(lines, index, target);
    if (values) {
      out.enum = values;
      if (out.ref === target) out.type = "string"; // a plain reference to an enum is a string value
    }
  }
  return out;
}

const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}
export const toJson = (v) => JSON.stringify(sortKeys(v), null, 2) + "\n";

export function typeLabel(p) {
  if (p.type === "array") return `array of ${p.itemsRef || p.itemsType || "unknown"}`;
  if (p.ref) return p.ref;
  return p.format ? `${p.type} (${p.format})` : p.type || "unknown";
}

/** Build the candidate for one property, or return {dropped: reason}. */
export function candidate(schemaName, schemaLoc, prop, ctx) {
  const id = slug(`graph-prop-${schemaName}-${prop.name}`);
  const subject = `microsoft.graph.${schemaName}.${prop.name}`;
  const type = typeLabel(prop);
  const parts = [`In the Microsoft Graph v1.0 description the property ${prop.name} of ${schemaName} has type ${type}`,
    prop.nullable ? "and can be null" : "and is not marked nullable"];
  if (prop.enum) parts.push(`and takes these values: ${prop.enum.join(", ")}`);
  let statement = parts.join(" ") + ".";
  if (prop.deprecated) statement += ` It is marked deprecated${prop.removalDate ? `, removal date ${prop.removalDate}` : ""}.`;
  const data = { name: prop.name, schema: schemaName, type: prop.type, nullable: prop.nullable, deprecated: prop.deprecated };
  if (prop.format) data.format = prop.format;
  if (prop.ref) data.ref = prop.ref;
  if (prop.itemsRef) data.itemsRef = prop.itemsRef;
  if (prop.itemsType) data.itemsType = prop.itemsType;
  if (prop.enum) data.enum = prop.enum;
  if (prop.navigation) data.navigationProperty = true;
  if (prop.removalDate) data.removalDate = prop.removalDate;
  if (prop.deprecatedDate) data.deprecatedDate = prop.deprecatedDate;
  const record = {
    schema: "fact/1",
    type: "fact",
    id,
    entity: "graph-property",
    subject,
    services: ctx.services(schemaName),
    statement,
    data,
    source: {
      pin: PIN,
      path: REPO_PATH,
      lines: `${prop.first}-${prop.last}`,
      url: `https://github.com/microsoftgraph/msgraph-metadata/blob/${ctx.commit}/${REPO_PATH}#L${prop.first}-L${prop.last}`,
      changes: "restructured",
    },
    sourceHash: sha256(ctx.lines.slice(prop.first - 1, prop.last).join("\n")),
    extracted: { method: "script", by: VERSION, on: ctx.today },
    status: "extracted",
    created: ctx.today,
    updated: ctx.today,
  };
  if (subject.length > CAPS.subject) return { dropped: "subject-over-cap" };
  if (statement.length > CAPS.statement) return { dropped: "statement-over-cap" };
  if (MIXED_OUTPUT.test(statement) || MIXED_OUTPUT.test(subject)) return { dropped: "mixed-output" };
  if (toJson(record).length > CAPS.file) return { dropped: "file-over-cap" };
  return { record };
}

const servicesFor = (name) => (/^(conditionalAccess|namedLocation|ipNamedLocation|countryNamedLocation|authenticationStrength|authenticationContext|policyDeletable|caPolicies)/i.test(name)
  ? ["entra", "graph"] : ["intune", "graph"]);

/** The whole run on text already read. Pure: returns candidates and the summary counts. */
export function extract(text, { commit, today, pathList = PATH_LIST, services = servicesFor }) {
  const lines = text.split("\n");
  const index = indexFile(lines);
  const { names, matchedPaths } = schemasForPaths(lines, index, pathList);
  const ctx = { commit, today, lines, services };
  const wanted = new Set(names);
  // Properties a schema inherits are on its parent, so the parents of a wanted schema are read too.
  const queue = [...names];
  while (queue.length) {
    const name = queue.shift();
    for (const parent of parents(lines, index.schemas.get(name))) {
      if (!wanted.has(parent) && index.schemas.has(parent)) { wanted.add(parent); queue.push(parent); }
    }
  }
  const candidates = [];
  const dropped = [];
  const errors = [];
  const bySchema = {};
  for (const name of [...wanted].sort()) {
    const props = schemaProperties(lines, index, name);
    if (props === null) { errors.push({ path: REPO_PATH, message: `schema ${name} not found` }); continue; }
    bySchema[name] = props.length;
    for (const prop of props) {
      const r = candidate(name, index.schemas.get(name), prop, ctx);
      if (r.record) candidates.push(r.record);
      else dropped.push({ path: `${REPO_PATH}#${name}.${prop.name}`, reason: r.dropped });
    }
  }
  const ids = new Set();
  for (const c of candidates) {
    if (ids.has(c.id)) errors.push({ path: REPO_PATH, message: `two candidates share the id ${c.id}` });
    ids.add(c.id);
  }
  const count = (f) => candidates.filter(f).length;
  return {
    candidates,
    dropped,
    errors,
    counts: {
      paths: matchedPaths.length,
      schemas: wanted.size,
      properties: candidates.length,
      withEnum: count((c) => c.data.enum),
      enumValues: candidates.reduce((s, c) => s + (c.data.enum ? c.data.enum.length : 0), 0),
      deprecated: count((c) => c.data.deprecated),
      nullable: count((c) => c.data.nullable),
      bySchema,
    },
  };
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
  for (const k of ["openapi", "commit", "today"]) if (!args[k]) { console.error(`missing --${k}`); return 2; }
  if (!/^[0-9a-f]{40}$/.test(args.commit)) { console.error("--commit must be the 40 character commit of the pin"); return 2; }
  const started = new Date().toISOString();
  const runTime = args["run-time"] || started.replace(/[-:]/g, "").replace(/\.\d+/, "");
  const run = `graph-openapi-${PIN}-${runTime}`;
  const outDir = join(args.out || "staging", run);
  const result = extract(readFileSync(args.openapi, "utf8"), { commit: args.commit, today: args.today });
  mkdirSync(join(outDir, "candidates"), { recursive: true });
  for (const c of result.candidates) writeFileSync(join(outDir, "candidates", `${c.id}.json`), toJson(c));
  const exit = result.errors.length ? 1 : 0;
  writeFileSync(join(outDir, "summary.json"), toJson({
    extractor: VERSION, pin: PIN, glob: REPO_PATH, run, started, ended: new Date().toISOString(),
    filesMatched: 1, filesRead: 1, filesSkipped: [], candidates: result.candidates.length,
    dropped: result.dropped, droppedMixedOutput: result.dropped.filter((d) => d.reason === "mixed-output").length,
    errors: result.errors, counts: result.counts, exit,
  }));
  console.log(`${run}: ${result.candidates.length} candidates, ${result.dropped.length} dropped, ${result.errors.length} errors`);
  console.log(JSON.stringify(result.counts, null, 2));
  return exit;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
