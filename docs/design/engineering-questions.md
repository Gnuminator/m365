# Engineering questions: do we need it?

Written 3 Dec 2026. The owner listed items from an earlier, larger project that we should think about here: planner orchestration, PR pipelines, CI, build tooling, performance, infrastructure, and what a self-hosted machine is for. The instruction was "treat each as a question, not a must": they came from a large, mature code project, and this one is a young knowledge project. So each item below is asked as "do we need it, and when", with the facts that decide it. The owner can overturn any answer.

Labels: **Verified** (seen in the repo or a result note), **Assumption**, **Not yet known**.

The rule behind every answer is the operating model's: add machinery only when a real failure shows the need. The lesson from the earlier project was that most pain came from missing checks and context, not from missing machinery.

## Summary table

| Question | Needed before building? | Answer in one line |
| --- | --- | --- |
| Planner orchestration | A light version, yes | The design exists (claude-workspace PR 5). Switch it on gradually after the owner answers D1 to D5 |
| PR pipeline | Already in place | Preflight, CI, independent review comment, merge bot. Add nothing now |
| CI | Already in place | Keep it lean. Add only what a failure justifies |
| Build tooling | No | There is no build step and no site framework yet. Revisit at the framework trial |
| Performance | Not for the site. Yes for the knowledge base size | Measure size and speed of extraction and search in the first slice |
| Infrastructure | Mostly no | GitHub and Actions carry everything. A private repo for the text snapshot is the one need |
| A self-hosted machine | No, and it should not be a dependency | Optional later role: private preview and a backup mirror |

## 1. Planner orchestration

**The question.** Who decides what runs, how do we avoid the owner reviewing hundreds of lines, and how do workers' findings turn into action.

**What exists.** The shared operating model defines roles (coordinator, planner, lane workers, readers, auditors), the pull rule from the board, limits (three lanes, stop at about 60 percent of context, three retries), and handovers. A fuller design for unattended operation is a draft PR in claude-workspace (PR 5, decision 0003): an epic, area, task backlog; a planner, workers and a reviewer as scheduled tasks; state on GitHub, not in sessions; housekeeping in Actions; a pinned control issue; a daily brief under 120 words with at most three decisions. The owner has not answered its decisions D1 to D5 (issue #72), and nothing is switched on.

**Do we need it?** A light version, yes, but not before the first slice exists. Reason: work is only worth automating once there is a repeatable pipeline (collect, extract, draft, verify, watch, account), and that pipeline is defined but untried. Switching on unattended workers before one area has gone through by hand would automate guesses.

**Position.** Run the first area by hand with a planner session and at most a few workers. Then switch on the scheduled version in steps, as PR 5 proposes. Keep the rule that the planner assigns work by the board's fixed order (priority, what it unblocks, oldest) and that workers never invent work.

**Assumptions to test.** Whether scheduled sessions can start worker tasks, what a session does when the usage limit hits mid task, and whether usage can be read (PR 5 lists these as Not yet known).

**Who decides.** The owner answers D1 to D5. Nothing else is his.

## 2. How workers' findings reach us without a 500 line review

This is the part of orchestration the owner cares about most, so separately.

**Position.** Every task ends with a short findings block in a fixed shape: new facts learned, open questions, risks, suggested issues, and whether anything needs the owner. The planner turns the routine findings into backlog issues by the decision tiers and only surfaces the real decisions, each with a recommendation, in one short brief. This is also in PR 5 (section 3.7).

**Why this works.** It moves the reading from him to us, and it keeps a trail in the PR for anyone who wants it. It fails if workers write long, vague findings. The fix is the fixed shape and a length cap.

**Test.** After the first ten tasks, count how many findings became issues, how many were noise, and how many decisions reached the owner. If more than a handful reach him a day, the tiers are wrong.

## 3. PR pipeline

**What exists (Verified in the repo).** Draft PR early, preflight before every push, CI on every PR through a shared workflow pinned to a commit, an independent review comment naming the head commit, and a merge bot that merges when the checks match. Changes to the operating model, CLAUDE.md and workflows go to the owner by hand.

**Do we need more?** No. The first batches showed the gap (no recorded review, merges stalled), and the review rule and the bot closed it.

**Watch for.** The bot waits on a review comment at the exact head commit, so any push after the review makes it stale. That is intended. Not yet known how it behaves with many PRs at once. Watch the first busy day.

## 4. CI

**What exists (Verified).** One job that runs `sh scripts/preflight.sh` through the shared workflow, on pull requests, on pushes to main, and on demand. Preflight covers room validation, the knowledge base record validator, dash checks, JavaScript syntax, and engine tests. Branch cleanup runs on a schedule.

**Do we need more?** Not yet. Candidates, in the order a real failure would justify them:

1. A secret scan, because the project must never hold a secret and the cost is small.
2. A check that a ready PR has a review comment at its head sha (issue #46 follows this idea; the bot already refuses without one).
3. Lint and format for the scripts (issue #40, priority 3).
4. A browser test, only when there is a site worth testing.

**Cost.** GitHub Free gives 2000 Actions minutes a month for private repos, and about 170 had been used (project memory, Assumption that it is still roughly right). Scheduled collectors are small. The S1 test ran in about a minute per clone. Large clones like the Entra docs (about 1.1 GB for the docs folder) cost minutes, so extraction should run in sparse, shallow clones and not every day without need.

## 5. Build tooling

**The question.** Do we need a build step, a bundler, a framework.

**Facts.** The current site is plain static HTML, CSS and ES modules with no build step and no dependencies, and tests run with Node's built in runner (Verified, `docs/engine.md`, `package.json`). The site framework decision is deferred (0001), and a trial is queued (#38).

**Do we need it?** No. The product being built first is the knowledge base, which is data and scripts, not a site. A site comes when there is something to show. Revisit at the framework trial, with the knowledge base records as the real test content.

**Position.** Keep zero dependencies as long as it is cheap to. The record validator already uses only the standard library, which keeps preflight free of installs.

## 6. Performance

Two different meanings.

**Site speed.** Not an issue yet. It will matter when a site serves thousands of records (search, navigation). Assumption: a static site with a prebuilt search index is enough. Decide at the framework trial.

**Knowledge base size and speed.** This one is real. Facts: the Entra docs folder is 1.1 GB with 16,211 files, of which about 58 MB is text, so images dominate (Assumption: figures were reported by the Learn coverage thread, spike S10, and are not recorded in `docs/research/`, so re-measure in the first slice). The full Azure docs repo is bigger and was not cloned. One file per record may not survive tens of thousands of records (Assumption it holds for the first slice).

**Do we need to act?** Yes, in the first slice: measure extraction time, record count, repo size with and without images, and search speed over the records. Store text only, no images, in the snapshot. Decide the query path (index and search script first, MCP server later, issue #78) from those numbers.

## 7. Infrastructure

**What we use.** GitHub (repo, Actions, issues), the Claude sessions, a Learn connector for spot checks. All verified in use. Nothing is hosted.

**What we may need.**

| Need | Answer |
| --- | --- |
| A private place for the text snapshot of docs repos (the owner creates it later, issue #81) | A private GitHub repo is the simplest. Size matters: text only, a few hundred MB at most for the first slices (Assumption, depends on the size measurement in the first slice). GitHub is not built for large binary data, and images are excluded |
| Backups (issue #76) | Exports of issues and labels, repo mirrors, memory notes, run weekly in Actions. Cheap and worth having. Not a blocker |
| Secrets for collectors | None for public feeds and repos. Message Center would need an app secret (issue #65, deferred) stored as an Actions secret |
| A preview site | Later. The plan stays the one in operating model section 9: a subdomain, a private VPN or access login, no router port forwarding |
| Separate bot identity for scheduled runs | Open question in issue #79. Needs an audit of what a scheduled session can reach |

**Do we need more?** No new accounts, no paid services, no servers before building starts. Anything new is ask first.

## 8. A private host

**Facts we have.** A private host may be available for previews. Earlier decisions: private preview from that host (not yet created), and no self-hosted runner for Actions. Not yet known: its specification, storage, spare capacity, and how much the project should rely on it.

**Do we need it?** No. Nothing in the first slice requires it, and a device on a private network is a poor single point of failure for a pipeline that should keep running when the owner is away.

**Roles it could play later, in order of usefulness:**

1. **An unrestricted network vantage point.** The research sandbox blocked many hosts (Tech Community, Substack, YouTube, Reddit, Learn). A self-hosted machine can check that feed addresses are real, a one time job, not a service (checklist item 2.10).
2. **Private preview.** Serve the site to the owner and a few testers, as already decided, when there is a site.
3. **A backup mirror** of the text snapshot, if a second copy is wanted.
4. **Not recommended:** hosting the collectors or the knowledge base query service as a dependency of the project. If the machine is off, the project would stall, and exposing a self-hosted device raises security questions.

**Position.** Treat the self-hosted machine as optional infrastructure that the project must never depend on. Ask before giving it any role that other work waits on.

## 9. What the owner could overturn

| Position | Overturn if |
| --- | --- |
| Run the first area by hand before automating | The owner would rather start unattended runs sooner and accept more rework |
| No new CI checks beyond a secret scan | The owner has seen a failure type here that we have not |
| No build tooling now | The owner wants a site earlier than the knowledge base |
| Snapshot in a private GitHub repo | The owner prefers storing it on a self-hosted machine (concern: availability) |
| The self-hosted machine stays optional | The owner wants it to run scheduled collectors (concern: single point of failure and exposure) |

## 10. Known unknowns

- What happens when the Claude usage limit hits in the middle of a scheduled task.
- Whether scheduled sessions can start workers and read the weekly limit.
- Actions minutes used this month.
- Knowledge base size after the first extraction, and whether one file per record scales.
- Private host specification, storage and spare capacity.
