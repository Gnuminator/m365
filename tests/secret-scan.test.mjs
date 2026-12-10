import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../scripts/secret-scan.mjs";

// Fixtures are built from fragments at run time, so this file itself holds no secret shaped text.
const rep = (s, n) => s.repeat(n);
const fixtures = {
  "private-key-block": "-----BEGIN " + "RSA PRIVATE KEY-----",
  "github-token": "ghp" + "_" + rep("a1", 20),
  "github-fine-grained-token": "github" + "_pat_" + rep("Ab9_", 15),
  "aws-access-key-id": "AK" + "IA" + rep("Q7", 8),
  "azure-storage-account-key": "Account" + "Key=" + rep("Ab+/", 12) + "==",
  "azure-shared-access-key": "SharedAccess" + "Key=" + rep("Zz9+", 10),
  "sas-signature": "https://x.blob.core.windows.net/c?sv=2022&si" + "g=" + rep("Ab%2B", 8),
  "entra-client-secret": "abc" + "8Q" + "~" + rep("Xy7.", 10),
  jwt: "ey" + "Jhbgcio" + "iJIUzI1NiJ9.ey" + "JzdWIiOiIxMjM0NTY3ODkw" + ".dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
  "slack-token": "xox" + "b-" + rep("1234567890-", 3),
  "anthropic-api-key": "sk" + "-ant-" + rep("api03_Ab", 6),
  "openai-style-key": "sk" + "-" + rep("Ab12", 12),
  "google-api-key": "AI" + "za" + rep("Ab1_-", 7),
  "npm-token": "npm" + "_" + rep("Ab12", 9),
  "stripe-live-key": "sk" + "_live_" + rep("Ab12", 6),
  "url-with-credentials": "postgres" + "://admin:" + "hunter22" + "@db.example.com/app",
  ["connection-string-" + "password"]: "Server=x;Pass" + "word=" + "hunter2x;Database=y",
  "generic-password-assignment": "pass" + "word = \"" + "hunter2hunter2" + "\"",
};

function makeRepo(files) {
  const root = mkdtempSync(join(tmpdir(), "secret-scan-"));
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

for (const [rule, text] of Object.entries(fixtures)) {
  test(`finds ${rule}`, () => {
    const root = makeRepo({ "notes/a.md": `line one\nconfig: ${text}\nline three\n` });
    const found = scan(root);
    assert.ok(found.some((f) => f.rule === rule && f.file === "notes/a.md" && f.line === 2), JSON.stringify(found));
  });
}

test("clean files pass", () => {
  const root = makeRepo({
    "README.md": "Plain words. A tenant id looks like a guid but is not a secret.\n",
    "a.json": '{"pin": "670712f0", "ref": "main"}\n',
  });
  assert.deepEqual(scan(root), []);
});

test("findings never contain the matched text", () => {
  const root = makeRepo({ "x.txt": fixtures["github-token"] + "\n" });
  const found = scan(root);
  assert.equal(found.length, 1);
  assert.deepEqual(Object.keys(found[0]).sort(), ["file", "line", "rule"]);
});

test("allow list silences one reviewed false positive, not others", () => {
  const root = makeRepo({
    "docs/example.md": fixtures["aws-access-key-id"] + "\n",
    "other.md": fixtures["aws-access-key-id"] + "\n",
    "scripts/secret-scan-allow.txt": "# reviewed\ndocs/example.md aws-access-key-id\n",
  });
  const found = scan(root);
  assert.equal(found.length, 1);
  assert.equal(found[0].file, "other.md");
});

test("binary files are scanned, not skipped", () => {
  const root = makeRepo({});
  writeFileSync(join(root, "b.bin"), Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(fixtures["github-token"])]));
  assert.ok(scan(root).some((f) => f.file === "b.bin" && f.rule === "github-token"));
});

test("a secret after 2 MB is still found", () => {
  const root = makeRepo({});
  writeFileSync(join(root, "big.txt"), Buffer.concat([Buffer.alloc(3 * 1024 * 1024, 97), Buffer.from("\n" + fixtures["github-token"] + "\n")]));
  assert.ok(scan(root).some((f) => f.file === "big.txt" && f.rule === "github-token"));
});

test("a file that cannot be read fails the scan, and the allow list can accept it", { skip: process.getuid && process.getuid() === 0 }, () => {
  const root = makeRepo({ "locked.txt": "plain\n" });
  chmodSync(join(root, "locked.txt"), 0);
  assert.deepEqual(scan(root).map((f) => f.rule), ["skipped-unreadable"]);
  mkdirSync(join(root, "scripts"));
  writeFileSync(join(root, "scripts", "secret-scan-allow.txt"), "locked.txt skipped\n");
  assert.deepEqual(scan(root), []);
});

test("plain words that mention passwords are not findings", () => {
  const root = makeRepo({
    "a.md": "Set the password to a long passphrase. password: required\nclient_secret = <your secret here>\napi_key = \"${KEY}\"\nhttps://example.com/path:80/x@y\n",
  });
  assert.deepEqual(scan(root), []);
});

test("a token in a UTF-16 file is found", () => {
  const root = makeRepo({});
  writeFileSync(join(root, "u16.txt"), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("key\n" + fixtures["github-token"] + "\n", "utf16le")]));
  assert.ok(scan(root).some((f) => f.file === "u16.txt" && f.rule === "github-token" && f.line === 2));
});

test("NUL bytes between the characters of a token do not hide it", () => {
  const root = makeRepo({});
  const spaced = fixtures["aws-access-key-id"].split("").join("\0");
  writeFileSync(join(root, "nul.dat"), Buffer.from("x\n" + spaced + "\n", "latin1"));
  assert.ok(scan(root).some((f) => f.file === "nul.dat" && f.rule === "aws-access-key-id"));
});
