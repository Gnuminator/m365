import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkAll, checkUrl, collect, report, stripFragment, urlsIn, USER_AGENT } from "../scripts/kb/links.mjs";

// A fake fetch: answers[url] is a list of answers used in turn, each { status, location } or an Error to throw.
function fakeFetch(answers, log = []) {
  return async (url, init) => {
    log.push({ url, method: init.method, ua: init.headers["user-agent"], redirect: init.redirect });
    const list = answers[url];
    const a = list.length > 1 ? list.shift() : list[0];
    if (a instanceof Error) throw a;
    return { status: a.status, headers: { get: (h) => (h === "location" ? a.location ?? null : null) } };
  };
}
const noSleep = async () => {};

test("urlsIn finds url and sourceUrl anywhere, ignores other strings", () => {
  const rec = { sources: [{ url: "https://a.example/x#L1" }], attribution: { sourceUrl: "https://b.example/" }, note: "https://c.example/" };
  assert.deepEqual(urlsIn(rec), ["https://a.example/x#L1", "https://b.example/"]);
  assert.equal(stripFragment("https://a.example/x#L1-L9"), "https://a.example/x");
});

test("collect reads knowledge, facts and pins, drops fragments, lists the files", () => {
  const root = mkdtempSync(join(tmpdir(), "kbl-"));
  for (const d of ["knowledge", "facts", "pins"]) mkdirSync(join(root, d));
  writeFileSync(join(root, "facts", "f.json"), JSON.stringify({ sources: [{ url: "https://a.example/p#L1" }] }));
  writeFileSync(join(root, "knowledge", "k.json"), JSON.stringify({ sources: [{ url: "https://a.example/p#L2" }] }));
  writeFileSync(join(root, "pins", "p.json"), JSON.stringify({ attribution: { sourceUrl: "https://b.example/" } }));
  const m = collect(root);
  assert.deepEqual([...m.keys()].sort(), ["https://a.example/p", "https://b.example/"]);
  assert.equal(m.get("https://a.example/p").length, 2);
});

test("200 is ok, 404 and 410 are dead, redirects are moved with the new address", async () => {
  const f = fakeFetch({
    "https://x.example/ok": [{ status: 200 }],
    "https://x.example/gone": [{ status: 404 }],
    "https://x.example/gone2": [{ status: 410 }],
    "https://x.example/old": [{ status: 301, location: "/new" }],
    "https://x.example/tmp": [{ status: 302, location: "https://y.example/n" }],
  });
  const o = { fetch: f, sleep: noSleep };
  assert.equal((await checkUrl("https://x.example/ok", o)).class, "ok");
  assert.equal((await checkUrl("https://x.example/gone", o)).class, "dead");
  assert.equal((await checkUrl("https://x.example/gone2", o)).class, "dead");
  const m = await checkUrl("https://x.example/old", o);
  assert.equal(m.class, "moved");
  assert.equal(m.location, "https://x.example/new");
  assert.equal((await checkUrl("https://x.example/tmp", o)).location, "https://y.example/n");
});

test("HEAD first, GET when HEAD gives 405, clear User-Agent, redirects not followed", async () => {
  const log = [];
  const f = fakeFetch({ "https://x.example/a": [{ status: 405 }, { status: 200 }] }, log);
  const r = await checkUrl("https://x.example/a", { fetch: f, sleep: noSleep });
  assert.equal(r.class, "ok");
  assert.deepEqual(log.map((l) => l.method), ["HEAD", "GET"]);
  assert.ok(log.every((l) => l.ua === USER_AGENT && l.redirect === "manual"));
  assert.match(USER_AGENT, /m365/);
});

test("timeout or connection error is unreachable, not dead, after two retries with growing waits", async () => {
  const waits = [];
  const log = [];
  const f = fakeFetch({ "https://x.example/t": [new Error("ECONNRESET")] }, log);
  const r = await checkUrl("https://x.example/t", { fetch: f, sleep: async (ms) => waits.push(ms), baseWait: 100 });
  assert.equal(r.class, "unreachable");
  assert.match(r.detail, /connection error/);
  assert.equal(log.length, 3);
  assert.deepEqual(waits, [100, 200]);
});

test("an abort is reported as timeout", async () => {
  const e = new Error("aborted");
  e.name = "AbortError";
  const r = await checkUrl("https://x.example/t", { fetch: fakeFetch({ "https://x.example/t": [e] }), sleep: noSleep });
  assert.equal(r.class, "unreachable");
  assert.equal(r.detail, "timeout");
});

test("a blocked answer (403) or server error is unreachable, and a retry can recover", async () => {
  const f = fakeFetch({ "https://x.example/b": [{ status: 403 }], "https://x.example/r": [{ status: 503 }, { status: 200 }] });
  const o = { fetch: f, sleep: noSleep };
  assert.equal((await checkUrl("https://x.example/b", o)).class, "unreachable");
  assert.equal((await checkUrl("https://x.example/r", o)).class, "ok");
});

test("checkAll waits at least the gap between two requests to the same host only", async () => {
  let t = 0;
  const sleeps = [];
  const f = fakeFetch({ "https://a.example/1": [{ status: 200 }], "https://a.example/2": [{ status: 200 }], "https://b.example/1": [{ status: 200 }] });
  const res = await checkAll(["https://a.example/1", "https://b.example/1", "https://a.example/2"], {
    fetch: f,
    now: () => t,
    sleep: async (ms) => { sleeps.push(ms); t += ms; },
    gapMs: 1000,
  });
  assert.equal(res.length, 3);
  assert.deepEqual(sleeps, [1000]);
});

test("report separates dead, moved and unreachable, and names the files", () => {
  const results = [
    { url: "https://a.example/d", class: "dead", detail: "HTTP 404" },
    { url: "https://a.example/m", class: "moved", location: "https://a.example/n", detail: "HTTP 301" },
    { url: "https://a.example/u", class: "unreachable", detail: "timeout" },
    { url: "https://a.example/k", class: "ok", detail: "HTTP 200" },
  ];
  const text = report(results, new Map([["https://a.example/d", ["content/kb/facts/f.json"]]]));
  assert.match(text, /dead \(404 or 410\): 1\n  https:\/\/a.example\/d \(HTTP 404\)\n    used in content\/kb\/facts\/f.json/);
  assert.match(text, /moved \(redirect\): 1\n  https:\/\/a.example\/m -> https:\/\/a.example\/n/);
  assert.match(text, /unreachable .*: 1\n  https:\/\/a.example\/u \(timeout\)/);
  assert.match(text, /ok: 1/);
});
