// Tests for scripts/board/actions-minutes.mjs with fake API data, no network and no gh.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jobMinutes, summarise, formatSummary, collect } from "../scripts/board/actions-minutes.mjs";

const job = (start, end, labels = ["ubuntu-latest"]) => ({ started_at: start, completed_at: end, labels });
const runs = [
  { id: 1, name: "CI", created_at: "2026-12-03T10:00:00Z" },
  { id: 2, name: "CI", created_at: "2026-12-03T11:00:00Z" },
  { id: 3, name: "Merge bot", created_at: "2026-12-04T09:00:00Z" },
  { id: 4, name: "CI", created_at: "2026-11-30T23:59:59Z" }, // last month
  { id: 5, name: "CI", created_at: "2027-01-01T00:00:00Z" }, // next month
];
const jobsByRun = {
  1: [job("2026-12-03T10:00:00Z", "2026-12-03T10:00:25Z")], // 25 s rounds up to 1 minute
  2: [job("2026-12-03T11:00:00Z", "2026-12-03T11:02:00Z"), job("2026-12-03T11:00:00Z", "2026-12-03T11:02:01Z")], // 2 and 3
  3: [job("2026-12-04T09:00:00Z", "2026-12-04T09:00:02Z", ["ubuntu-24.04"])], // 1
  4: [job("2026-11-30T23:59:59Z", "2026-12-01T00:30:00Z")],
  5: [job("2027-01-01T00:00:00Z", "2027-01-01T00:10:00Z")],
};

test("a job is rounded up to whole minutes, zero length and unfinished jobs count 0", () => {
  assert.equal(jobMinutes(job("2026-12-03T10:00:00Z", "2026-12-03T10:00:01Z")), 1);
  assert.equal(jobMinutes(job("2026-12-03T10:00:00Z", "2026-12-03T10:01:00Z")), 1);
  assert.equal(jobMinutes(job("2026-12-03T10:00:00Z", "2026-12-03T10:01:01Z")), 2);
  assert.equal(jobMinutes(job("2026-12-03T10:00:00Z", "2026-12-03T10:00:00Z")), 0);
  assert.equal(jobMinutes({ started_at: "2026-12-03T10:00:00Z", completed_at: null }), 0);
  assert.equal(jobMinutes({ started_at: null, completed_at: null }), 0);
});

test("sums by workflow for the month only", () => {
  const s = summarise(runs, jobsByRun, "2026-12");
  assert.equal(s.totalMinutes, 1 + 2 + 3 + 1);
  assert.deepEqual(s.byWorkflow, { CI: { runs: 2, jobs: 3, minutes: 6 }, "Merge bot": { runs: 1, jobs: 1, minutes: 1 } });
  assert.equal(s.runs, 3);
  assert.equal(s.jobs, 4);
  assert.deepEqual(s.runnerLabels, ["ubuntu-24.04", "ubuntu-latest"]);
});

test("other months give their own numbers", () => {
  assert.equal(summarise(runs, jobsByRun, "2026-11").totalMinutes, 31);
  assert.equal(summarise(runs, jobsByRun, "2027-01").totalMinutes, 10);
  assert.equal(summarise(runs, jobsByRun, "2026-10").totalMinutes, 0);
});

test("a run with no jobs listed adds a run and no minutes, a running job is counted as still running", () => {
  const s = summarise([{ id: 9, name: "CI", created_at: "2026-12-05T00:00:00Z" }], { 9: [{ started_at: "2026-12-05T00:00:00Z", completed_at: null, labels: [] }] }, "2026-12");
  assert.equal(s.totalMinutes, 0);
  assert.equal(s.jobsStillRunning, 1);
  assert.equal(summarise([{ id: 10, name: "X", created_at: "2026-12-05T00:00:00Z" }], {}, "2026-12").byWorkflow.X.runs, 1);
});

test("the printout shows the table, the total and the share of the plan", () => {
  const text = formatSummary(summarise(runs, jobsByRun, "2026-12"), 2000);
  assert.match(text, /Actions minutes for 2026-12/);
  assert.match(text, /CI\s+2\s+3\s+6/);
  assert.match(text, /total\s+3\s+4\s+7/);
  assert.match(text, /7 of 2000 minutes \(0\.4 percent\)/);
  assert.match(text, /Runner labels seen: ubuntu-24\.04, ubuntu-latest/);
});

test("collect asks for runs from the month start and for every attempt's jobs, and drops later months", async () => {
  const asked = [];
  const api = (path, key) => {
    asked.push(path);
    if (key === "workflow_runs") return runs;
    return jobsByRun[/runs\/(\d+)\/jobs/.exec(path)[1]];
  };
  const data = await collect("o/r", "2026-12", { api, today: "2026-12-31" });
  assert.ok(asked[0].includes("created=2026-12-01T00:00:00Z..2026-12-01T23:59:59Z&"));
  assert.equal(asked.filter((p) => p.includes("/actions/runs?created=")).length, 31, "one query per day");
  const jobQueries = asked.filter((p) => p.includes("/jobs"));
  assert.ok(jobQueries.length > 0 && jobQueries.every((p) => p.includes("filter=all")));
  assert.ok(!("5" in data.jobsByRun), "a run from the next month must not be fetched");
  assert.equal(summarise(data.runs, data.jobsByRun, "2026-12").totalMinutes, 7);
});

test("December rolls over to January for the upper bound", async () => {
  const data = await collect("o/r", "2026-12", { today: "2026-12-31", api: (p, k) => (k === "workflow_runs" ? [{ id: 1, name: "CI", created_at: "2026-12-31T23:59:59Z" }, { id: 2, name: "CI", created_at: "2027-01-01T00:00:00Z" }] : []) });
  assert.deepEqual(data.runs.map((r) => r.id), [1]);
});

test("collect splits a window that hits the 1,000 cap, fails only if one second is full, and only counts the days so far", async () => {
  // A day with 1,200 runs: the whole-day query is capped, each half returns its own runs.
  const day = Array.from({ length: 1200 }, (_, i) => ({ id: i + 1, name: "CI", created_at: i < 600 ? "2026-12-02T01:00:00Z" : "2026-12-02T20:00:00Z" }));
  const splitApi = (p, k) => {
    if (k !== "workflow_runs") return [];
    const [from, to] = /created=([^.]+Z)\.\.([^&]+Z)&/.exec(p).slice(1);
    if (!from.startsWith("2026-12-02")) return [];
    const inRange = day.filter((r) => r.created_at >= from && r.created_at <= to);
    return inRange.length === 1200 ? Array.from({ length: 1000 }, (_, i) => day[i]) : inRange;
  };
  const data = await collect("o/r", "2026-12", { api: splitApi, today: "2026-12-03" });
  assert.equal(data.runs.length, 1200, "no run lost or counted twice");
  const full = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: "CI", created_at: "2026-12-02T10:00:00Z" }));
  const api = (p, k) => (k === "workflow_runs" ? (p.includes("created=2026-12-02T") ? full : []) : []);
  await assert.rejects(collect("o/r", "2026-12", { api, today: "2026-12-03" }), /in one second/);
  const asked = [];
  await collect("o/r", "2026-12", { today: "2026-12-03", api: (p, k) => { asked.push(p); return []; } });
  assert.equal(asked.length, 3, "days after today are not asked for");
});
