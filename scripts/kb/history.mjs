// Shows what a knowledge base record said before, from git history only (task #341, area #291).
// Usage: node scripts/kb/history.mjs <record id> [--repo <dir>]
// Looks for content/kb/knowledge/<id>.json, then facts/, then events/, and lists every commit that changed
// the file, newest first, with date, author and the claim text (the `claim` field, or `statement` on facts)
// before and after. No new store, no network: it only runs `git log` and `git show`.
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TYPE_DIRS = ["knowledge", "facts", "events"];

const git = (repo, args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export function findRecord(repo, id) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`not a record id: ${id}`);
  for (const dir of TYPE_DIRS) {
    const p = `content/kb/${dir}/${id}.json`;
    if (existsSync(join(repo, p))) return p;
  }
  // A record deleted since is still in history: ask git which folder held it.
  for (const dir of TYPE_DIRS) {
    const p = `content/kb/${dir}/${id}.json`;
    if (git(repo, ["log", "--all", "--format=%H", "-n", "1", "--", p]).trim()) return p;
  }
  return null;
}

// The claim text of a record, or null when the file at that commit is missing or not JSON.
function claimOf(repo, hash, path) {
  try {
    const d = JSON.parse(git(repo, ["show", `${hash}:${path}`]));
    return d.claim ?? d.statement ?? null;
  } catch {
    return null;
  }
}

// Returns [{ hash, date, author, path, before, after, changed }], newest first.
export function history(repo, id) {
  const path = findRecord(repo, id);
  if (!path) throw new Error(`record not found: ${id}`);
  const out = git(repo, ["log", "--follow", "--name-only", "--format=%x1e%H%x1f%aI%x1f%an", "--", path]);
  const commits = out
    .split("\x1e")
    .filter((b) => b.trim())
    .map((b) => {
      const [head, ...files] = b.split("\n");
      const [hash, date, author] = head.split("\x1f");
      // --follow with --name-only lists the path the file had in that commit.
      return { hash, date, author, path: files.map((f) => f.trim()).find(Boolean) ?? path };
    });
  return commits.map((c, i) => {
    const after = claimOf(repo, c.hash, c.path);
    const older = commits[i + 1];
    const before = older ? claimOf(repo, older.hash, older.path) : null;
    return { ...c, before, after, changed: before !== after };
  });
}

export function format(entries, id) {
  const lines = [`History of ${id}: ${entries.length} commit${entries.length === 1 ? "" : "s"}, newest first`];
  for (const e of entries) {
    lines.push("", `${e.hash.slice(0, 10)}  ${e.date}  ${e.author}`);
    if (!e.changed) lines.push("  claim unchanged (other fields changed)");
    else if (e.before === null) lines.push(`  claim added: ${e.after}`);
    else {
      lines.push(`  claim was: ${e.before}`);
      lines.push(`  claim now: ${e.after}`);
    }
  }
  return lines.join("\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--repo");
  const repo = i >= 0 ? args.splice(i, 2)[1] : fileURLToPath(new URL("../..", import.meta.url));
  const id = args[0];
  if (!id) {
    console.error("Usage: node scripts/kb/history.mjs <record id> [--repo <dir>]");
    process.exit(2);
  }
  try {
    process.stdout.write(format(history(repo, id), id));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
