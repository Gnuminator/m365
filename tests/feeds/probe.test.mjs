// Offline tests for scripts/feeds/probe.mjs. No network: every response is a fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSources, parseFeed, probe, formatTable } from "../../scripts/feeds/probe.mjs";

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:a10="http://www.w3.org/2005/Atom"><channel><title>t</title>
<lastBuildDate>Wed, 02 Dec 2026 23:58:27 Z</lastBuildDate>
<item><title>a</title><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate><a10:updated>2026-12-02T23:58:27Z</a10:updated></item>
<item><title>b</title><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><updated>2026-12-02T12:00:00Z</updated>
<entry><title>x</title><updated>2026-12-01T00:00:00Z</updated></entry><entry><title>y</title><updated>2026-12-02T12:00:00Z</updated></entry></feed>`;
const JSONFEED = JSON.stringify({ items: [{ date_published: "2026-11-20T00:00:00Z" }, { date_published: "2026-11-25T00:00:00Z" }] });
const HTML = "<!DOCTYPE html><html><head><title>Blog</title></head><body>no feed here</body></html>";

function fakeFetch(map) {
  return async (url) => {
    const r = map[url];
    if (r instanceof Error) throw r;
    if (typeof r === "function") return r(url);
    return new Response(r.body, { status: r.status ?? 200, headers: { "content-type": r.type ?? "text/plain" } });
  };
}

test("parseSources reads the Feed or API column of the ranked table", () => {
  const md = [
    "Intro text with `https://example.com/ignored` in it.",
    "",
    "| # | Source | Covers | Feed or API | Status of feed |",
    "|---|---|---|---|---|",
    "| 1 | Roadmap | things | RSS `https://a.example/rss` | Verified |",
    "| 2 | Blog | things | Pattern `https://b.example/feed/` and `https://other.example/` | Assumption |",
    "| 3 | Same board | things | Same pattern, no address | Assumption |",
    "| x | Not numbered | things | `https://c.example/feed` | n/a |",
    "",
    "| Channel | Companion |",
    "|---|---|",
    "| 7 | `https://d.example/rss` |",
  ].join("\n");
  assert.deepEqual(parseSources(md), [
    { id: "1", name: "Roadmap", url: "https://a.example/rss" },
    { id: "2", name: "Blog", url: "https://b.example/feed/" },
  ]);
});

test("parseSources reads the real sources note", async () => {
  const { readFileSync } = await import("node:fs");
  const found = parseSources(readFileSync(new URL("../../docs/research/news-sources.md", import.meta.url), "utf8"));
  assert.ok(found.length >= 10, `found ${found.length}`);
  assert.ok(found.every((s) => /^https?:\/\//.test(s.url)));
});

test("parseFeed counts items and finds the newest date for rss, atom and json", () => {
  assert.deepEqual(parseFeed(RSS, "application/rss+xml"), { kind: "rss", items: 2, newest: "2026-12-02" });
  assert.deepEqual(parseFeed(ATOM, "application/atom+xml"), { kind: "atom", items: 2, newest: "2026-12-02" });
  assert.deepEqual(parseFeed(JSONFEED, "application/json"), { kind: "json", items: 2, newest: "2026-11-25" });
});

test("parseFeed marks html and plain text as not a feed", () => {
  assert.equal(parseFeed(HTML, "text/html").kind, "html");
  assert.equal(parseFeed("hello", "text/plain").kind, "other");
});

test("probe reports a good feed", async () => {
  const r = await probe("https://f.example/rss", { fetchImpl: fakeFetch({ "https://f.example/rss": { body: RSS, type: "application/rss+xml; charset=utf-8" } }) });
  assert.equal(r.status, "200");
  assert.equal(r.type, "application/rss+xml");
  assert.equal(r.kind, "rss");
  assert.equal(r.items, 2);
  assert.equal(r.newest, "2026-12-02");
  assert.equal(r.bytes, Buffer.byteLength(RSS));
  assert.equal(r.note, "");
});

test("probe flags non-feed html with status 200", async () => {
  const r = await probe("https://h.example/", { fetchImpl: fakeFetch({ "https://h.example/": { body: HTML, type: "text/html" } }) });
  assert.equal(r.status, "200");
  assert.equal(r.kind, "html");
  assert.match(r.note, /not a feed/);
});

test("probe reports an http error", async () => {
  const r = await probe("https://e.example/", { fetchImpl: fakeFetch({ "https://e.example/": { body: "gone", status: 404 } }) });
  assert.equal(r.status, "404");
  assert.match(r.note, /HTTP error/);
});

test("probe notes a redirect", async () => {
  const fetchImpl = async () => {
    const res = new Response(RSS, { status: 200, headers: { "content-type": "application/rss+xml" } });
    Object.defineProperty(res, "url", { value: "https://moved.example/rss" });
    return res;
  };
  const r = await probe("https://old.example/rss", { fetchImpl });
  assert.match(r.note, /redirected/);
  assert.equal(r.kind, "rss");
});

test("probe reports a network error without throwing", async () => {
  const err = Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
  const r = await probe("https://n.example/", { fetchImpl: fakeFetch({ "https://n.example/": err }) });
  assert.equal(r.status, "ERR");
  assert.equal(r.note, "ENOTFOUND");
});

test("probe times out", async () => {
  const hang = (url) => new Promise(() => {});
  const fetchImpl = (url, opts) =>
    new Promise((_, reject) => {
      opts.signal.addEventListener("abort", () => reject(new Error("aborted")));
      hang(url);
    });
  const r = await probe("https://slow.example/", { fetchImpl, timeoutMs: 30 });
  assert.equal(r.status, "ERR");
  assert.match(r.note, /timeout/);
});

test("formatTable prints a header, a rule and one row each", () => {
  const rows = [
    { id: "1", status: "200", kind: "rss", items: 2, newest: "2026-12-02", bytes: 2048, type: "application/rss+xml", note: "", url: "https://f.example/rss" },
    { id: "2", status: "ERR", kind: "none", items: 0, newest: "", bytes: 0, type: "", note: "ENOTFOUND", url: "https://n.example/" },
  ];
  const lines = formatTable(rows).split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^#\s+status\s+kind\s+items\s+newest\s+size\s+type\s+note\s+address$/);
  assert.match(lines[2], /2 KB/);
  assert.match(lines[3], /ENOTFOUND/);
});
