// Tenant evidence rule (docs/design/tenant-evidence.md): tracked files must not carry tenant ids,
// tenant domains or email addresses. This test scans the files git would commit and fails with
// rule, file and line only, never the matched text. It lives here, not in scripts/preflight.sh,
// because preflight is a guardrail path; `npm test` runs it inside preflight anyway.
// Allow list: docs/design/tenant-evidence-allow.txt, one `path rule` pair per line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const GUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

export const RULES = [
  // A tenant domain such as name.onmicrosoft.com. Placeholder names are fine.
  {
    name: "tenant-domain",
    re: /\b[A-Za-z0-9-]+\.onmicrosoft\.com\b/g,
    ok: (m) => /^(contoso|fabrikam|example|yourtenant|your-tenant|tenant|mytenant)\./i.test(m),
  },
  // A GUID on the same line as the words tenant, tenantId or subscription.
  {
    name: "tenant-guid",
    re: new RegExp(`(?:tenant|subscription)[^\\n]{0,80}?\\b${GUID}\\b|\\b${GUID}\\b[^\\n]{0,80}?(?:tenant|subscription)`, "gi"),
    ok: (m) => /\b(0{8}-0{4}-0{4}-0{4}-0{12}|12345678-1234-1234-1234-123456789012|aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee)\b/i.test(m),
  },
  // An email address. Reserved example domains and GitHub no reply addresses are fine.
  {
    name: "email-address",
    re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g,
    ok: (m) => /(@(example\.(com|org|net)|contoso\.com|fabrikam\.com|northwind\.com)|\.(example|invalid|test|localhost))$|@(users\.noreply\.github\.com|noreply\.github\.com|anthropic\.com)$/i.test(m),
  },
];

const MAX_BYTES = 2 * 1024 * 1024;

function listFiles(root) {
  try {
    const out = execFileSync("git", ["-C", root, "ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    });
    return out.split("\0").filter(Boolean);
  } catch {
    return [];
  }
}

const ALLOW_DIR = "docs/design/tenant-evidence-allow.d";

// The old single file plus every fragment in the .d folder. A PR adds a NEW fragment file instead of
// editing a shared file, so two PRs never conflict.
function readAllow(root) {
  const files = [];
  const old = join(root, "docs/design/tenant-evidence-allow.txt");
  if (existsSync(old)) files.push(old);
  const dir = join(root, ALLOW_DIR);
  if (existsSync(dir)) {
    for (const name of readdirSync(dir).sort()) if (name.endsWith(".txt")) files.push(join(dir, name));
  }
  const pairs = new Set();
  for (const file of files) {
    for (const raw of readFileSync(file, "utf8").split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      pairs.add(line.replace(/\s+/g, " "));
    }
  }
  return pairs;
}

export function scan(root, files = listFiles(root)) {
  const allow = readAllow(root);
  const found = [];
  for (const file of files) {
    // This test file and the allow list hold fixtures and examples by design.
    if (file === "docs/design/tenant-evidence-allow.txt" || file === "tests/tenant-evidence.test.mjs") continue;
    // A fragment .txt in the .d folder may quote reviewed values in its # comment lines, as the old file does.
    // Its other lines are scanned, and any other file type in that folder is scanned in full.
    const fragment = file.startsWith(ALLOW_DIR + "/") && file.endsWith(".txt");
    let text;
    try {
      const buf = readFileSync(join(root, file));
      if (buf.length > MAX_BYTES || buf.includes(0)) continue;
      text = buf.toString("utf8");
    } catch {
      continue;
    }
    text.split("\n").forEach((line, i) => {
      if (fragment && line.trim().startsWith("#")) return;
      for (const rule of RULES) {
        if (allow.has(`${file} ${rule.name}`)) continue;
        for (const m of line.matchAll(rule.re)) {
          if (rule.ok(m[0])) continue;
          found.push({ file, line: i + 1, rule: rule.name });
        }
      }
    });
  }
  return found;
}

// Fixtures are built from fragments, so this file holds no tenant shaped text itself.
const fixtures = {
  "tenant-domain": "acme" + "corp.onmicro" + "soft.com",
  "tenant-guid": "tenantId: 3f2b9c1e" + "-7a4d-4e8b-9c3a-1b2d3e4f5a6b",
  "email-address": "jane.doe" + "@" + "acmecorp.org",
};

function makeRepo(files) {
  const root = mkdtempSync(join(tmpdir(), "tenant-evidence-"));
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

for (const [rule, text] of Object.entries(fixtures)) {
  test(`finds a planted ${rule}`, () => {
    const root = makeRepo({ "notes/a.md": `line one\nevidence: ${text}\nline three\n` });
    const found = scan(root, ["notes/a.md"]);
    assert.ok(found.some((f) => f.rule === rule && f.file === "notes/a.md" && f.line === 2), JSON.stringify(found));
  });
}

test("placeholder values pass", () => {
  const root = makeRepo({
    "a.md": [
      "Sign in as admin@" + "contoso.com or user@" + "example.com.",
      "Test commits use t@" + "example.invalid or bot@" + "host.test.",
      "Domain contoso.onmicro" + "soft.com is a placeholder.",
      "tenantId: 00000000-0000-0000-0000-000000000000",
      "A GUID alone, 3f2b9c1e-7a4d-4e8b-9c3a-1b2d3e4f5a6b, is a Graph object id.",
    ].join("\n"),
  });
  assert.deepEqual(scan(root, ["a.md"]), []);
});

test("findings never contain the matched text", () => {
  const root = makeRepo({ "x.txt": fixtures["email-address"] + "\n" });
  const found = scan(root, ["x.txt"]);
  assert.equal(found.length, 1);
  assert.deepEqual(Object.keys(found[0]).sort(), ["file", "line", "rule"]);
});

test("allow list silences one reviewed file and rule, not others", () => {
  const root = makeRepo({
    "docs/example.md": fixtures["email-address"] + "\n",
    "docs/other.md": fixtures["email-address"] + "\n",
    "docs/design/tenant-evidence-allow.txt": "# reviewed\ndocs/example.md email-address\n",
  });
  const found = scan(root, ["docs/example.md", "docs/other.md"]);
  assert.deepEqual(found, [{ file: "docs/other.md", line: 1, rule: "email-address" }]);
});

test("allow list fragments in the .d folder work and add up", () => {
  const root = makeRepo({
    "docs/a.md": fixtures["email-address"] + "\n",
    "docs/b.md": fixtures["email-address"] + "\n",
    "docs/c.md": fixtures["email-address"] + "\n",
    "docs/design/tenant-evidence-allow.txt": "docs/a.md email-address\n",
    "docs/design/tenant-evidence-allow.d/pr-one.txt": "# reviewed\ndocs/b.md email-address\n",
  });
  const found = scan(root, ["docs/a.md", "docs/b.md", "docs/c.md"]);
  assert.deepEqual(found, [{ file: "docs/c.md", line: 1, rule: "email-address" }]);
});

test("a non-.txt file in the .d folder is scanned, and fragment code lines are scanned too", () => {
  const root = makeRepo({
    "docs/design/tenant-evidence-allow.d/x.md": fixtures["email-address"] + "\n",
    "docs/design/tenant-evidence-allow.d/y.txt": "# " + fixtures["email-address"] + "\n" + fixtures["email-address"] + "\n",
  });
  const found = scan(root, ["docs/design/tenant-evidence-allow.d/x.md", "docs/design/tenant-evidence-allow.d/y.txt"]);
  assert.deepEqual(found, [
    { file: "docs/design/tenant-evidence-allow.d/x.md", line: 1, rule: "email-address" },
    { file: "docs/design/tenant-evidence-allow.d/y.txt", line: 2, rule: "email-address" },
  ]);
});

test("the repo has no tenant evidence", () => {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const found = scan(root);
  assert.deepEqual(found, [], "tenant evidence found (rule, file, line): " + JSON.stringify(found));
});
