// Writes synthetic knowledge base records for the scale test (area #118, task #440).
// Usage: node scripts/kb/synth.mjs <n> <outdir> [seed]
//   n       how many records to write (facts and knowledge records, pins are extra)
//   outdir  an existing or new folder OUTSIDE the repo, for example one made with mktemp -d
//   seed    whole number, default 1. The same seed and n give byte identical files.
// The folder gets the same layout as content/: kb/pins, kb/facts, kb/knowledge, plus links to the
// repo's schema and vocab folders, so `python3 content/validate_kb.py <outdir>` checks it.
// Mix and sizes follow the real records on 4 Dec 2026: about 86 percent Graph operation facts, 7 percent enum
// facts, 7 percent knowledge records, 1 to 6 permission rows per operation. Facts say what they are: ids start
// with "synth-", pins are copies of three real pins under synth ids. Nothing here is real knowledge: never copy
// these records into content/kb.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");
const CONTENT = join(REPO, "content");
const DATE = "2026-12-04";

// Small seeded generator (mulberry32). Same seed, same sequence.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, list) => list[Math.floor(r() * list.length)];
const between = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pad = (n, w) => String(n).padStart(w, "0");
const hex = (r, len) => Array.from({ length: len }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");

const RESOURCES = [
  "conditionalAccessPolicy", "namedLocation", "deviceCompliancePolicy", "managedDevice", "authenticationStrengthPolicy",
  "deviceConfiguration", "mobileApp", "windowsAutopilotDeploymentProfile", "directoryRole", "servicePrincipal",
];
const VERBS = [
  ["GET", "list"], ["GET", "get"], ["POST", "create"], ["PATCH", "update"], ["DELETE", "delete"], ["PUT", "set"],
];
const PERMISSION_STEMS = [
  "Policy.Read.All", "Policy.ReadWrite.ConditionalAccess", "DeviceManagementConfiguration.Read.All",
  "DeviceManagementConfiguration.ReadWrite.All", "DeviceManagementManagedDevices.Read.All", "Directory.Read.All",
  "Application.ReadWrite.All", "RoleManagement.Read.Directory",
];
const ENUM_WORDS = [
  "unknown", "compliant", "noncompliant", "conflict", "error", "inGracePeriod", "block", "mfa", "allow", "audit",
  "enabled", "disabled", "reportOnly", "unknownFutureValue", "high", "medium", "low", "none",
];
const WORDS = [
  "policy", "device", "grant", "control", "report", "only", "state", "default", "unassigned", "enrollment",
  "compliance", "session", "filter", "location", "risk", "token", "legacy", "assignment", "profile", "group",
];
const KINDS = ["limit", "behaviour", "gotcha"];
const SERVICES = [["entra", "graph"], ["intune", "graph"], ["entra"], ["intune"], ["entra", "intune"]];

function realPins() {
  // Three real pins give the real field set. Copies get a synth id and a fresh looking commit.
  const dir = join(CONTENT, "kb", "pins");
  const want = ["graph-devx-content", "msgraph-metadata", "entra-docs"];
  return want.map((prefix) => {
    const file = readdirSync(dir).find((f) => f.startsWith(prefix + "-") && f.endsWith(".json"));
    if (!file) throw new Error(`no pin starting with ${prefix} in content/kb/pins`);
    return JSON.parse(readFileSync(join(dir, file), "utf8"));
  });
}

function pinCopy(pin, r) {
  const commit = hex(r, 40);
  return { ...pin, id: `synth-${pin.id.replace(/-[0-9a-f]+$/, "")}-${commit.slice(0, 8)}`, commit, retrieved: DATE, lastSeenLive: DATE, created: DATE };
}

function slug(parts) {
  return parts.join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

function permissions(r) {
  const count = between(r, 1, 6);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ kind: i % 2 === 0 ? "delegated" : "application", name: pick(r, PERMISSION_STEMS), leastPrivileged: r() < 0.5 });
  }
  const seen = new Set();
  return out.filter((p) => {
    const key = `${p.kind}/${p.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extracted() {
  return { method: "script", by: "synth.mjs v1", on: DATE };
}

function graphFact(i, r, pin) {
  const resource = pick(r, RESOURCES);
  const [method, verb] = pick(r, VERBS);
  const path = `/synthetic/${resource}s/${pad(i, 6)}`;
  const perms = permissions(r);
  const id = slug(["synth", "graph", verb, resource, pad(i, 6)]);
  return {
    schema: "fact/1",
    type: "fact",
    id,
    entity: "graph-operation",
    subject: `${method} ${path}`,
    services: pick(r, SERVICES),
    statement: `Synthetic record ${i}: ${method} ${path} lists ${perms.length} permission row(s). Not a real operation.`,
    data: { method, path, operationId: `synthetic.${resource}.${verb}${pad(i, 6)}`, permissions: perms },
    source: {
      pin: pin.id,
      path: `${pin.pathScope[0]}/synthetic-${pad(Math.floor(i / 100), 4)}.json`,
      url: `https://example.com/synthetic/${id}`,
      changes: "restructured",
    },
    sourceHash: hex(r, 64),
    extracted: extracted(),
    status: "extracted",
    created: DATE,
    updated: DATE,
  };
}

function enumFact(i, r, pin) {
  const count = between(r, 2, 9);
  const values = [...new Set(Array.from({ length: count }, () => pick(r, ENUM_WORDS)))];
  const resource = pick(r, RESOURCES);
  const id = slug(["synth", "enum", resource, pad(i, 6)]);
  return {
    schema: "fact/1",
    type: "fact",
    id,
    entity: "enum",
    subject: `microsoft.graph.synthetic${pad(i, 6)}`,
    services: pick(r, SERVICES),
    statement: `Synthetic record ${i}: the type has these values: ${values.join(", ")}. Not a real type.`,
    data: { of: `${resource}.state${pad(i, 6)}`, values },
    source: {
      pin: pin.id,
      path: `${pin.pathScope[0]}/openapi.yaml`,
      lines: `${between(r, 1, 900000)}-${between(r, 900001, 950000)}`,
      url: `https://example.com/synthetic/${id}`,
      changes: "as-is",
    },
    sourceHash: hex(r, 64),
    extracted: extracted(),
    status: "extracted",
    created: DATE,
    updated: DATE,
  };
}

function knowledge(i, r, pin, facts) {
  const id = slug(["synth", "know", pad(i, 6)]);
  const w = () => pick(r, WORDS);
  const based = [];
  const n = Math.min(facts.length, between(r, 0, 2));
  for (let k = 0; k < n; k++) based.push(`fact/${pick(r, facts)}`);
  return {
    schema: "knowledge/1",
    type: "knowledge",
    id,
    kind: pick(r, KINDS),
    title: `Synthetic note ${i} about ${w()} ${w()}`,
    services: pick(r, SERVICES),
    claim: `Synthetic claim ${i}: a ${w()} ${w()} behaves in its own way when the ${w()} ${w()} is set. This is generated filler, not knowledge.`,
    caveat: `Generated filler. Not yet known whether anything here is true, because nothing here was read from a source.`,
    basedOn: [...new Set(based)],
    sources: [
      {
        pin: pin.id,
        path: `${pin.pathScope[0]}/synthetic-${pad(i, 6)}.md`,
        lines: `${between(r, 1, 40)}-${between(r, 41, 90)}`,
        url: `https://example.com/synthetic/${id}`,
        changes: "reworded",
      },
    ],
    trust: { label: "unverified" },
    status: "draft",
    reviewEveryDays: pick(r, [90, 180, 365]),
    authors: [{ kind: "script", ref: "synth.mjs v1" }],
    created: DATE,
    updated: DATE,
  };
}

// Writes n records and returns counts. Records are written as they are made, so memory stays flat.
export function synth(n, outdir, seed = 1) {
  if (!Number.isInteger(n) || n < 1) throw new Error("n must be a whole number of 1 or more");
  if (!Number.isInteger(seed)) throw new Error("seed must be a whole number");
  const out = resolve(outdir);
  const repoReal = realpathSync(REPO);
  const outReal = existsSync(out) ? realpathSync(out) : out;
  if (outReal === repoReal || outReal.startsWith(repoReal + sep)) throw new Error("outdir must be outside the repo");
  const r = rng(seed);
  const kb = join(out, "kb");
  for (const d of ["pins", "facts", "knowledge"]) mkdirSync(join(kb, d), { recursive: true });
  const link = (name) => {
    const target = join(out, name);
    if (!existsSync(target)) symlinkSync(join(CONTENT, name), target);
  };
  link("schema");
  link("vocab");
  const [devx, meta, entra] = realPins().map((p) => pinCopy(p, r));
  for (const p of [devx, meta, entra]) writeFileSync(join(kb, "pins", `${p.id}.json`), JSON.stringify(p, null, 2) + "\n");
  const counts = { facts: 0, knowledge: 0, pins: 3 };
  const factIds = [];
  const write = (folder, rec) => writeFileSync(join(kb, folder, `${rec.id}.json`), JSON.stringify(rec, null, 2) + "\n");
  for (let i = 1; i <= n; i++) {
    const roll = r();
    // The first record is always a fact, so a knowledge record always has something to point at.
    if (i > 1 && roll >= 0.93) {
      write("knowledge", knowledge(i, r, entra, factIds.length > 200 ? factIds.slice(-200) : factIds));
      counts.knowledge++;
    } else if (roll >= 0.86) {
      const rec = enumFact(i, r, meta);
      write("facts", rec);
      factIds.push(rec.id);
      counts.facts++;
    } else {
      const rec = graphFact(i, r, devx);
      write("facts", rec);
      factIds.push(rec.id);
      counts.facts++;
    }
  }
  return counts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [nArg, outdir, seedArg] = process.argv.slice(2);
  if (!nArg || !outdir) {
    console.error("Usage: node scripts/kb/synth.mjs <n> <outdir> [seed]");
    process.exit(2);
  }
  try {
    const started = Date.now();
    const c = synth(Number(nArg), outdir, seedArg === undefined ? 1 : Number(seedArg));
    console.log(`wrote ${c.facts} facts, ${c.knowledge} knowledge records and ${c.pins} pins to ${outdir} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
