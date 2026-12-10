// Feed probe: requests every feed address the same way and prints one table row each:
// status, content type, kind, item count, newest item date, size.
// Usage:
//   node scripts/feeds/probe.mjs                       reads addresses from docs/research/news-sources.md
//   node scripts/feeds/probe.mjs --md <file>           reads another markdown file with the same table
//   node scripts/feeds/probe.mjs --url <address> ...   probes only these addresses
//   node scripts/feeds/probe.mjs --timeout <seconds>   per request limit, default 20
// Read only: GET requests, no credentials, nothing written. The body of a response is data and is
// never followed or executed; only counted and dated. Exit code is 0 even when feeds fail, because
// a failing feed is a result, not an error of the probe. Not yet known: addresses behind a proxy
// that Node fetch does not use by default (set NODE_USE_ENV_PROXY=1 on Node 22.21 or later).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_MD = "docs/research/news-sources.md";

// Reads addresses from the "Feed or API" column of the ranked table in the sources note.
// A row counts when its first cell is a number. The first https address in backticks in the
// column that is headed "Feed or API" is taken (pattern guesses are probed as they stand and
// reported as failing if they are wrong, which is the point of the probe).
export function parseSources(markdown) {
  const lines = markdown.split("\n");
  const sources = [];
  let feedCol = -1;
  let nameCol = -1;
  for (const line of lines) {
    if (!line.trim().startsWith("|")) {
      feedCol = -1;
      continue;
    }
    const cells = line.split("|").map((c) => c.trim());
    cells.shift();
    cells.pop();
    const head = cells.findIndex((c) => /^feed or api$/i.test(c));
    if (head !== -1) {
      feedCol = head;
      nameCol = cells.findIndex((c) => /^source$/i.test(c));
      continue;
    }
    if (feedCol === -1 || !/^\d+$/.test(cells[0] || "")) continue;
    const m = /`(https?:\/\/[^`\s]+)`/.exec(cells[feedCol] || "");
    if (!m) continue;
    sources.push({ id: cells[0], name: (cells[nameCol === -1 ? 1 : nameCol] || "").replace(/[`*]/g, ""), url: m[1] });
  }
  return sources;
}

const DATE_TAGS = ["pubDate", "updated", "published", "dc:date", "lastBuildDate"];

function newestDate(values) {
  let best = NaN;
  for (const v of values) {
    const t = Date.parse(v.trim());
    if (!Number.isNaN(t) && (Number.isNaN(best) || t > best)) best = t;
  }
  return Number.isNaN(best) ? null : new Date(best).toISOString().slice(0, 10);
}

// Classifies a response body as rss, atom, json feed, html or other, and counts items.
export function parseFeed(text, contentType = "") {
  const head = text.slice(0, 2000).toLowerCase();
  const trimmed = text.trimStart();
  if (trimmed.startsWith("{") || trimmed.startsWith("[") || /json/i.test(contentType)) {
    try {
      const data = JSON.parse(text);
      const items = Array.isArray(data) ? data : Array.isArray(data.items) ? data.items : Array.isArray(data.value) ? data.value : null;
      if (items) {
        const dates = [];
        for (const it of items) {
          for (const k of ["date_published", "date_modified", "pubDate", "published", "updated", "modified", "created"]) {
            if (it && typeof it[k] === "string") dates.push(it[k]);
          }
        }
        return { kind: "json", items: items.length, newest: newestDate(dates) };
      }
    } catch {
      // fall through to the markup checks
    }
  }
  if (/<rss[\s>]/.test(head) || /<channel[\s>]/.test(text.slice(0, 5000).toLowerCase())) {
    const dates = [];
    for (const tag of DATE_TAGS) {
      const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]+)</${tag}>`, "gi");
      for (const m of text.matchAll(re)) dates.push(m[1]);
      const nsRe = new RegExp(`<[a-z0-9]+:${tag}(?:\\s[^>]*)?>([^<]+)</[a-z0-9]+:${tag}>`, "gi");
      for (const m of text.matchAll(nsRe)) dates.push(m[1]);
    }
    return { kind: "rss", items: (text.match(/<item[\s>]/gi) || []).length, newest: newestDate(dates) };
  }
  if (/<feed[\s>]/.test(head) || /<feed[\s>]/.test(text.slice(0, 5000).toLowerCase())) {
    const dates = [];
    for (const tag of ["updated", "published"]) {
      for (const m of text.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]+)</${tag}>`, "gi"))) dates.push(m[1]);
    }
    return { kind: "atom", items: (text.match(/<entry[\s>]/gi) || []).length, newest: newestDate(dates) };
  }
  if (/<!doctype html|<html[\s>]/.test(head)) return { kind: "html", items: 0, newest: null };
  return { kind: "other", items: 0, newest: null };
}

async function readLimited(res, limit) {
  if (!res.body) return { text: await res.text(), bytes: 0, truncated: false };
  const reader = res.body.getReader();
  const chunks = [];
  let bytes = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    chunks.push(value);
    if (bytes >= limit) {
      truncated = true;
      await reader.cancel();
      break;
    }
  }
  const text = new TextDecoder("utf-8").decode(Buffer.concat(chunks));
  return { text, bytes, truncated };
}

// Probes one address. fetchImpl and timeoutMs can be replaced, which is how the tests run offline.
export async function probe(url, { fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const started = Date.now();
  const out = { url, status: "", type: "", kind: "", items: 0, newest: "", bytes: 0, ms: 0, note: "" };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      redirect: "follow",
      signal: ctl.signal,
      headers: { "user-agent": "m365-feed-probe/1 (read only)", accept: "application/rss+xml, application/atom+xml, application/json, text/xml, */*;q=0.5" },
    });
    out.status = String(res.status);
    out.type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (res.url && res.url !== url) out.note = "redirected";
    const { text, bytes, truncated } = await readLimited(res, MAX_BYTES);
    out.bytes = bytes || Buffer.byteLength(text);
    if (truncated) out.note = (out.note ? out.note + ", " : "") + "truncated at 8 MB";
    const feed = parseFeed(text, out.type);
    out.kind = feed.kind;
    out.items = feed.items;
    out.newest = feed.newest || "";
    if (!res.ok) out.note = (out.note ? out.note + ", " : "") + "HTTP error";
    else if (feed.kind === "html" || feed.kind === "other") out.note = (out.note ? out.note + ", " : "") + "not a feed";
  } catch (err) {
    out.status = "ERR";
    out.kind = "none";
    out.note = ctl.signal.aborted ? `timeout after ${Math.round(timeoutMs / 1000)}s` : String(err && err.cause && err.cause.code ? err.cause.code : err && err.message ? err.message : err).slice(0, 80);
  } finally {
    clearTimeout(timer);
    out.ms = Date.now() - started;
  }
  return out;
}

export function formatTable(rows) {
  const cols = [
    ["#", (r) => r.id || ""],
    ["status", (r) => r.status],
    ["kind", (r) => r.kind],
    ["items", (r) => String(r.items)],
    ["newest", (r) => r.newest || "-"],
    ["size", (r) => (r.bytes ? `${Math.round(r.bytes / 1024)} KB` : "-")],
    ["type", (r) => r.type || "-"],
    ["note", (r) => r.note || ""],
    ["address", (r) => r.url],
  ];
  const cells = rows.map((r) => cols.map(([, f]) => f(r)));
  const widths = cols.map(([h], i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
  const line = (arr) => arr.map((c, i) => c.padEnd(widths[i])).join("  ").trimEnd();
  return [line(cols.map(([h]) => h)), line(widths.map((w) => "-".repeat(w))), ...cells.map(line)].join("\n");
}

async function main(argv) {
  let md = DEFAULT_MD;
  let timeoutMs = 20000;
  const urls = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--md") md = argv[++i];
    else if (argv[i] === "--url") urls.push(argv[++i]);
    else if (argv[i] === "--timeout") timeoutMs = Number(argv[++i]) * 1000;
    else {
      console.error(`unknown argument: ${argv[i]}`);
      process.exit(2);
    }
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error("timeout must be a positive number of seconds");
    process.exit(2);
  }
  const sources = urls.length ? urls.map((url, i) => ({ id: String(i + 1), name: url, url })) : parseSources(readFileSync(md, "utf8"));
  if (!sources.length) {
    console.error("no feed addresses found");
    process.exit(2);
  }
  const rows = await Promise.all(sources.map(async (s) => ({ ...(await probe(s.url, { timeoutMs })), id: s.id })));
  console.log(formatTable(rows));
  const ok = rows.filter((r) => r.status.startsWith("2") && (r.kind === "rss" || r.kind === "atom" || r.kind === "json")).length;
  console.log(`\n${ok} of ${rows.length} addresses returned a feed. Probed ${new Date().toISOString()}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
