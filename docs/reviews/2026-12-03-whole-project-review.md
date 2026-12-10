# Whole project review, 3 Dec 2026 (evening)

Reviewer: a fresh session that built none of this. Asked by the owner to be a skeptic, now that the backlog has been deepened. Scope: the three repos (`m365`, `claude-workspace`, `m365-docs`) at main, the live issue board (549 issues), the control issue #99 and the Actions history.

Labels used: **Verified** (I read it or ran it today), **Inferred** (my reasoning from what I read), **Assumption**, **Not yet known**.

## 1. The short version

The groundwork is careful and honest in tone, and the safety thinking is better than most projects at this size. But the project has built far more process than product, and a few things that look like safety are conventions, not locks. Five points matter most:

1. **The autopilot will silently stop working within days.** Its board snapshot reads only the newest 500 open items. There are 536 now, and the control issue #99 sits at position 474. (Verified.) When it falls out, every session sees "control issue missing" and idles, quietly.
2. **"Verified" is the name of the product, but nothing is verified yet.** 94 extracted facts, 7 knowledge records, all labelled `unverified`. The one audit (7 of 7 right) was a Claude session checking Claude's work from text alone. That is a start, not an accuracy number.
3. **Independent review and the guardrails are honour system.** Every agent is the owner's GitHub login, there is no branch protection on the free plan, and the merge bot accepts any "Review by X" comment from that login. The reviewer is the same model class as the workers. Decision 0011 widened what the bot merges on that basis.
4. **The owner's strongest area has the weakest sources.** Endpoint (Intune, Defender) comes third and fourth, from September fork copies of repos Microsoft has closed. (Verified in `docs/research/learn-retirement-routes.md` and the MANIFEST.)
5. **The backlog is stubs, not tasks.** 220 of 265 tasks say "Inputs: Not yet written". Only 11 tasks are eligible for the autopilot right now. Four workers will run out of work in well under a day, which also works against the owner's goal of using up the week's allowance.

Nothing here is a reason to stop. All of it is fixable in small PRs and two or three decisions. The ranked list is in section 3.

## 2. How I checked, and what I did not

Done:
- Read the vision, scope, operating model, autopilot README and playbooks, decisions 0001 to 0011, the audit procedure, ingestion safety, the retirement routes note, the MANIFEST, the merge bot workflow and its shared source, `preflight.sh`, `tick.mjs`.
- Pulled all 549 issues and computed counts (labels, boilerplate, dependencies, cycles, overlap). Read 6 tasks in full, picked at random (seed fixed), plus 4 epics and areas.
- Spot checked 2 knowledge records and 1 fact against the pinned upstream files, fetched from GitHub at the pinned commits.
- Read the entra-docs README and LICENSE at the pinned commit.
- Read Actions history (the last 30 runs).

Not done:
- I did not run the room engine or play a room.
- I did not read the full text of the 7 knowledge records against all their sources, only 2 of them.
- I could not read branch protection or Actions settings (the token is refused). My statement that the free plan lacks branch protection on private repos is from decision 0003 plus a search that did not give a clean answer. **Not yet known** until someone looks at the repo settings page.
- I did not review `claude-workspace` beyond the merge bot, operating model and decision files.
- I did not test the secret scan against real secrets.
- Legal reading is mine and not legal advice.

## 3. Findings, ranked

Severity: **High** (fix before more automation runs), **Medium** (fix soon), **Low** (tidy up).

### High

**H1. The autopilot snapshot truncates at 500 items and #99 is near the edge.**
Evidence (Verified): `scripts/autopilot/tick.mjs` loops `page <= 5` at 100 per page, issues sorted newest first by default. Open items today: 533 issues plus 3 PRs, 536. #99 is item 474 by recency. The 36 oldest open items are already invisible to the planner. If the control issue is not found the script reports MISSING and every session ends quietly. That fails safe, but silently, and it spends a planner and worker session every hour doing nothing.
How soon (Inferred): the planner writes new tasks and the owner adds issues. 26 more open items push #99 out. Days, not weeks.
Fix: fetch the control issue by its number (or by a `control` label) in a separate call. Paginate until empty and print a warning line when the snapshot is cut short. Add a test with 600 fake items.
Note: `scripts/autopilot/` is a guardrail path, so this needs the owner's hand merge. I did not open an issue (this review was asked to write one PR only), so someone should file it as a `needs-owner` task.

**H2. Review and guardrails are conventions, and the review is done by the same kind of model.**
Evidence (Verified):
- The bot takes a comment `Review by <name>: pass at <sha>. Findings: none open.` from any `OWNER`, `MEMBER` or `COLLABORATOR`. All sessions act as the owner's login. The only author check is that the reviewer name does not contain the author's session id. Written down as limits 1 and 2 in claude-workspace decision 0002.
- Anyone with write access can push to `main` directly. No branch protection on the free plan (decision 0003, **not verified** by anyone).
- Decision 0011 (the owner's choice) moved everything except the guardrail list to bot merge after one review pass. The reviewer slot runs on the default model, same as the workers, while the reviewer playbook says "strongest model available" and decision 0011 says "Not yet known" whether it is strong enough. Those three statements disagree.
- Files that can weaken checks and are NOT protected (Verified from `merge-bot.yml`): `content/validate_kb.py`, `content/validate.py`, `content/schema/`, `content/tests/`, `tests/engine.test.mjs`, `package.json`, `CLAUDE.md`, `docs/operating-model.md` and the shared operating model in claude-workspace. `CLAUDE.md` is loaded as instructions by every session. A bot-merged PR can rewrite "never merge your own PR" there.
Why it matters: this is acceptable while the repo is private, nobody is attacking it, and the only risk is a model mistake. It stops being acceptable the moment a session reads hostile text and holds write tools (see M2).
Fixes, cheapest first:
1. Detective control, no money: a daily job (or a planner step) lists every PR merged in the last 24 hours with its reviewer name, whether that name appears in the PR's own commits, and which non-guardrail "check" files it touched. It goes into the daily brief. If `CLAUDE.md`, the operating model, validators or schemas changed, it says so on the first line.
2. Add `content/validate*.py`, `content/schema/`, `content/tests/` and `tests/` to a second list the reviewer must read twice, or to the protected paths.
3. Real enforcement: a paid plan gives branch protection with required checks on private repos (**Assumption**, check on GitHub's plans page before relying on it). The owner said no spend in 0003, so this is a question for him, not a recommendation to act on.
The owner's call needed on the `CLAUDE.md` and operating model part: he chose "keep only the guardrails" on purpose. My pushback is that these two files change what every session does, so "merged without anyone looking" is a bigger step than for ordinary docs. The cheap middle path is fix 1 (bot still merges, but he sees it first thing the next morning).

**H3. The product is called verified and no record is verified.**
Evidence (Verified): `content/kb/` holds 94 facts, 7 knowledge records (all `trust: unverified`, `status: draft`), 0 change events. No `checked-against-docs`, no `tested-in-tenant`. The audit in PR 273 reports 7 of 7 right, by one Claude session, text only, no tenant. The audit procedure itself says same-model blind spots are an Assumption, and 7 records cannot support an accuracy number at any confidence.
What I checked myself (Verified): the "does not block enrollment" record cites line 53 of `policy-all-users-device-compliance.md`, and that line is the note it paraphrases. The Authenticator record's two cited pages say what the record says they say. The first slice work is careful.
A fact that deserves a closer look (Verified, upstream): the extracted fact for `DELETE /identity/conditionalAccess/authenticationContextClassReferences/{id}` lists `Policy.Read.ConditionalAccess` as a permission for DELETE. That is what `permissions.json` at the pinned commit really says (`methods: ["DELETE","GET"]` for that permission). The extractor is faithful. But a read permission that can delete is implausible, and nothing in the pipeline flags it. Whether Learn lists it the same way is **Not yet known**. So "script extracted, no opinion" can faithfully copy an upstream error, and layer 1 has no plausibility check.
Also (Inferred): the 94 facts are API operation and permission lists from one source. That is lookup data Graph Explorer already gives. The admin value is in the 7 knowledge records, which are 5 percent of the output.
Fix:
1. Define "verified" in one paragraph that the owner signs: what a label means, who may set it, and that `checked-against-docs` needs a human spot check on a sample, not only a second Claude session.
2. Take the 7 knowledge records to `tested-in-tenant` in the demo tenant (the owner said test use is fine). Even 3 would show whether the trust ladder works. This needs the lab decision (#29), which is already waiting on him.
3. Add a plausibility rule to the extractor: a `Read` permission on a write method gets a flag in the record, not a silent pass.
4. Report accuracy only with the sample size next to it ("7 of 7, one auditor, text only").

**H4. The endpoint sources are the weakest, and the order puts them behind Entra and Azure.**
Evidence (Verified, from `scope.md` and the MANIFEST): E3 Intune comes from `merill/memdocs` at 2 Sept, E4 Defender from `Erfantls/defender-docs` at 8 Sept. Both upstream repos are closed. The MANIFEST says nobody compared the forks with the originals, and the defender copy is five weeks older than the newest fork seen. E1 (Entra CA) is where the first slice went.
Why it matters: the stated audience is admins and security engineers, endpoint first, and the owner is strongest on endpoint. The "always current" promise cannot hold for the two areas he knows best, because the source is frozen and freshness depends on rendered Learn pages with restrictive terms.
Fix: put "frozen at 2 Sept 2026" (or 8 Sept) on every record from those copies, in the schema, not in prose. Decide now whether the plan is to refresh them by lookup, by Software Heritage (not tested), or to treat them as history. Do this before E3 and E4 get tasks.

**H5. The backlog is deep in count and shallow in content, and the autopilot will run dry.**
Evidence (Verified, counts from the live board):
- 549 issues: 43 epics, about 32 areas, 265 `Task:` issues, 59 older pre-backlog issues (#6 to #80) not linked to any epic.
- 220 of 265 tasks: `Inputs: Not yet written`. 262 of 265: `Out of scope: Anything not listed under Output`. 265 of 265: the same Verification line.
- 38 tasks have a "Done when" under 30 characters, for example "Reviewed.", "Ask-first (storage).", "Counts match. Time recorded." Three cite `sc6`, `sc8` or `lg1`, ids defined nowhere in the repo or docs (Verified by search).
- Priorities are inflated: of 265 tasks, 39 are P0 and 115 are P1 (43 percent).
- Only 11 ready tasks sit under the two active epics (#104, #119). Together those epics hold about 26 tasks. With 4 workers on an hourly schedule until Sat 06:00 (about 58 hours), that is gone in a day or two, then workers idle.
- Eight of the knowledge epics (#215, #223, #230, #237, #246, #254, #260, #264) each hold exactly one task, "write the source and scope note". They are placeholders.
Inferred risk: the planner playbook (step 7) says "write the next tasks from the area issue". It never says "promote the existing task stubs first". A planner reading it literally will write new issues that duplicate the 265 stubs.
Fix:
1. Add to the planner playbook: promote an existing stub before writing a new task, and refuse to promote a task whose Inputs are the boilerplate or whose Done when is under 30 characters or names an undefined id. (`docs/autopilot/` is a guardrail path, so the owner merges it.)
2. Collapse the placeholder epics (and the product epics that cannot start for weeks) into rows of `scope.md` and open the issue at activation. Every open issue costs snapshot space (H1), review attention and a false sense of readiness.
3. Link or close the 59 old issues. Examples of overlap: #21 and #456 (source registry), #25 and #556 and #557 (freshness and link checks), #20 and #35 and epic #134 (coverage), #36 and #464 (change detection), #17 and #18 and epic #142 (checklists).
4. Widen `active_epics` in #99 to keep the workers busy (see the owner's question at the end).
5. Rename them honestly: "task stubs" until Inputs are written.

### Medium

**M1. Documents disagree with each other and with reality.** All Verified.
- #99's body says "Tonight 2" workers; the setting is 4. This is the one page the owner reads on his phone.
- The planner playbook step 11 says "raise `max_workers` from 2 to 4 on Friday"; it is already 4. The playbooks describe a 2-hourly cadence in places and hourly in others; decision 0008 says hourly.
- Daily brief time: 09:10 in `daily-brief.md`, 09:00 in `unattended-operation.md`, `0004-sparring-process.md` and the planner playbook. All "Assumption".
- claude-workspace has two decision files numbered 0004. The M365 board lint task (#325) would catch this class of error, but is not built, and 18 backlog tasks write into `docs/decisions/`, so parallel workers will collide on numbers.
- CLAUDE.md requires `Revisit on:` in decisions with overruled objections. 1 of 11 decision files has one. Some decisions had no objection to record, but 0003 (free plan, never verified) and 0011 (reviewer strength unknown) both name risks and set no revisit date.
- Scope A18 says "existing five rooms". There are six room files.
Fix: one cleanup PR for the non-guardrail items. A numbering check in preflight. The autopilot items go to the owner.

**M2. The ingestion safety rule is not what the autopilot actually does.** Verified from `ingestion-safety.md` and the README rule 8.
The rule says a session that reads untrusted text holds no write tool. Workers are ordinary sessions with `git push` and `gh` under the owner's login. They read snapshot text, including the two fork copies from third parties, and issue text written by other sessions. The page itself says "Not yet known" whether a scheduled session can run with a restricted tool list. No collector should run before that is answered. Audit tasks that read fork text hold write tools today.
Today's risk is low (the text is documentation, the repo is private) but combined with H2 (no real lock on `main`) the rule's own safety argument has a gap.
Fix: answer the restricted-tools question first; until then, no task that reads third party text may also push, or a task that does is limited to Microsoft-owned repos. Put it in the worker playbook.

**M3. Preflight and CI check less than the docs suggest.**
Verified: preflight runs the room validator, the KB validator and unit tests, the secret scan, the dash check, `node --check` and the node tests. It does not check: that a PR touches only the paths in its task's `Touches`; that every pin resolves (task #409 is backlog); that the guardrail list in `merge-bot.yml` equals README rule 3 (the file comment says "keep equal", no test does); or that decision numbers are unique. The secret scan does not cover the `m365-docs` repo, which has no CI at all (1.2 GB checked out).
Fix: one test that compares the two guardrail lists; the numbering check; a CI on `m365-docs` that at least runs the secret scan and the MANIFEST hash check (#419).

**M4. Licensing is handled carefully, with three gaps.**
Good (Verified): the Entra pin records the real conflict. I read the README (CC-BY-4.0 for docs) and the LICENSE file (plain MIT, no CC text) at the pinned commit. Both permit reuse with credit, and the pin applies credit and a change notice either way. Decision 0007 keeps out the Graph docs repo for its conflicting licence (per the record, **not re-checked by me**). Trademark limits from the README are carried into the rules.
Gaps:
1. Credits point at `MicrosoftDocs/memdocs` and `defender-docs` commits that no reader can open. For a knowledge base whose promise is "check it yourself", a citation to an unreachable repo is weak. The record should say "source no longer public, copy held privately".
2. The fork copies depend on the forks being unmodified (Assumption, MANIFEST). Six forks agreeing on one commit is good evidence, not proof. Software Heritage would be the independent check (#416, ready).
3. Learn rendered pages are under Learn terms (personal, non-commercial, no derivative works without consent, per `knowledge-base-and-tools.md`). Private use is fine. Any public or paid step needs a reading by someone qualified. There is no single launch checklist that lists this and the trademark and screenshot questions together. A24 should produce that list.

**M5. Autopilot state lives in one issue anyone with the login can edit.** Inferred, consistent with decision 0011 ("control issue guard: Not yet known"). The playbooks tell sessions not to edit control lines. Nothing enforces it. Fine for now; record it as an accepted limit next to H2.

### Low

- **L1. Branch cleanup is still in `dry-run: true`** ("first run only") with 21 branches open. Switch it off dry-run after one read of the log. (Workflow path, the owner's merge.)
- **L2. Rooms are the fun part and the furthest away.** The owner's original ask was to build on the escape rooms. Play is backlogged until the base exists. My view (opinion, not a finding): rooms do not need the base to start, and a room's claims could be the first customers of the record format. One room whose answers cite records would test the format sooner and be more fun than another audit.
- **L3. Process volume.** Seven process documents (two operating models, board, autopilot README, three playbooks, unattended operation, sparring) for one reader. The daily brief is the right idea. Keep it the only thing he must read.
- **L4. Sample records** under `content/kb/samples/` use placeholder commits and are excluded by a `sample` flag. Fine, but nothing stops a real record citing a sample pin except the reviewer. A validator rule would.

## 4. Answers to the six questions

1. **Vision and scope.** The vision is clear: a verified Microsoft knowledge base, products on top. Scope is too wide for the evidence: 12 knowledge epics, 14 product epics, 26 areas, against 7 knowledge records. Realistic if "scope" means "what we may do eventually" and the active list is two or three areas. Not realistic as a plan of record.
2. **Backlog.** Depth in count, not in content (H5). No dependency cycles, no dangling or closed dependencies, no `blocked` label without a dependency (all Verified by script). Real duplicates among the new tasks: none worth merging; the six near matches are the intended "source and scope note per epic". Overlap with the 59 old issues is real. No size L tasks, good. Priority labels carry little signal.
3. **Operating model.** Sparring and decisions work and are written plainly. Weak spots: the "Revisit on" rule is mostly unused, decisions 0003 and 0011 rest on unverified claims, and merge rules rely on honour (H2). The daily brief time is not agreed.
4. **Pipelines and automation.** CI and the merge bot work in practice (32 merged PRs in the closed list, 27 today per the planner's status comment, and the Actions history shows the bot running). The fail-closed control logic is good design. Failure modes: H1 (silent idle), H2, M2, M3. Also: the reviewer takes up to 3 PRs per hourly run; with 4 workers that is enough, but a limit hit mid-review leaves a PR that is labelled neither pass nor fail (the bot just waits). Fine.
5. **Verification and sources.** The record format and audit procedure are well thought out (source first, sample rule, escalation rule). The gap is in practice: no human check, no tenant test, one auditor. Licensing see M4. Retired docs: the snapshot is the right move, and the MANIFEST is honest about what is assumed.
6. **Missing before building.** Section 5.

## 5. What is missing before building can start

1. Fix H1 so the autopilot does not silently stop.
2. One paragraph that defines "verified" and who may grant each label, signed by the owner.
3. At least 3 records taken to `tested-in-tenant` by hand, to prove the ladder can be climbed. Needs the lab decision (#29).
4. An answer to "can a scheduled session run with no write tool", before any collector.
5. A decision on enforcement (H2): accept with a detective check, or pay for branch protection.
6. Slice 2 run through the pipeline by the autopilot with little hand work. Phase 2's own exit test says this, and it should come before breadth. Candidate: Exchange mail authentication (SPF, DKIM, DMARC), which is listed as a slice in the memory notes and has public sources.
7. A plausibility check in the extractor and a rule for flagging odd upstream data.
8. A launch checklist covering Learn terms, trademark and screenshots (A24).
9. Fresh stubs rewritten for the 11 to 26 tasks the autopilot will actually run first. Everything else can wait.

Not needed yet: the site framework, hosting, the home server, the tutor, tools. They only block Phase 5.

## 6. Decisions for the owner

Posted as cards in the thread, with a recommendation each:

1. Enforcement: accept the honour system with a daily check in the brief, or look at a paid plan.
2. Which epics the autopilot may work on next, so the workers do not run dry.
3. Whether to collapse the placeholder epics out of the issue list into `scope.md`.

## 7. Follow-up work this review did not do

- Fixes for H1 to H5 are not made here. This is a review, not a repair.
- A second reader should check the claim in M4 about the Graph docs repo licences (I relied on the decision record).
- A short playtest of the six rooms in a browser.

## 8. Which epics the autopilot should take on next (groundwork only)

Counts are open task stubs and how many are `status:ready` today (Verified from the live board). `needs-owner` tasks are skipped by the autopilot. Ranking is my judgment (Inferred): it favours epics that fix the problems in this review, then ones with ready work, and leaves out anything that builds knowledge.

| Rank | Epic | Tasks, ready | Why now |
| --- | --- | --- | --- |
| 1 | #278 Operating model and board | 9, 5 | Fixes M1 (stale docs, duplicate numbers) and holds the board lint and decision numbering checks. Most ready work. |
| 2 | #284 Sparring and decision process | 11, 5 | Decision template, revisit dates, idea form. Fixes the unused `Revisit on:` rule. |
| 3 | #178 Quality, freshness and metrics | 6, 3 | Link and pin checks, staleness report. Closes part of M3. |
| 4 | #283 Monitoring, cost and agent observability | 11, 3 | Usage ledger and the detective merge check from H2. Also shows whether the week's allowance is really being used. |
| 5 | #285 Onboarding and runbooks | 8, 3 | Runbooks for adding a source and promoting an area. Low risk, useful for any later session. |
| 6 | #190 Backups and continuity | 6, 2 | Mirrors and issue export. Cheap insurance for the 1.2 GB `m365-docs` copy and the board. |
| 7 | #181 Legal, licence and launch | 7, 2 | Launch checklist (M4). Two of its tasks need the owner and are skipped. |
| 8 | #186 Security and safety of ingestion | 2, 1 | Small, and the restricted tools question (M2) must be answered before any collector. |

Hold back for now:
- #279 Autopilot (1 ready) and #286 Repo security (1 ready, 2 need the owner): mostly guardrail paths, the owner merges them. Take them one task at a time.
- #282 Builds and releases, #281 Taxonomy, #280 Record format evolution: depend on the first slice being proven. #152 Lab and tenants needs the tenant decision (#29).
- #110 Extraction and #124 Change tracking: these build the knowledge pipeline, so out of scope for this list.
- #171 Site and #175 Hosting: no ready tasks, and they only matter in Phase 5.

Suggested setting: add 278, 284, 178, 283 to `active_epics` now (that is 14 more ready tasks), then 285 and 190 once the first four drain. Keep `active_areas` at 4 or raise it to 6, since the new epics are small. The autopilot has 11 eligible ready tasks today, so without this the workers run dry.
