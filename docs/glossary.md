# Glossary of project words

Issue #398, epic #285. The words we use on the board, in the autopilot playbooks and in the record format, one plain sentence each. It is not the content glossary of epic #281 (product names and aliases), which will live in `content/glossary/`. Where a word is defined elsewhere, the source is named, and that source wins if the two differ.

Sources: `docs/board.md`, `docs/autopilot/` (README, planner, worker, reviewer, stop-rules), `docs/design/kb-record-format.md`, `docs/design/change-tracking.md`, `docs/decisions/0006` and `0013`.

| Word | What it means |
| --- | --- |
| Account (step) | The last standard step of an area: update the numbers in the epic, close the area and activate the next one. |
| Active area | An area the planner has switched on, so tasks for it are written and picked up. The cap is `active_areas`. |
| Active epic | An epic listed in the work plan issue, so the autopilot may work on its tasks. At most `max_active_epics` at a time. |
| Area | A group of tasks inside an epic, written as an issue titled `Area:`. A stub (`status:backlog`) has no tasks yet. |
| Autopilot | The scheduled planner, workers and reviewer that keep the project moving while the owner is away. |
| Back pressure | The planner promotes no new tasks while the review queue is over `review_queue_limit`. |
| Blocked | A task waiting on another issue named under "Depends on". It carries the label `blocked`. |
| Brief | The one daily summary the coordinator sends the owner at 09:10 local time, built from the planner's latest `Status` comment. In change tracking, "the brief" is also the weekly list of Microsoft changes. |
| Claim | A worker assigning a task to itself, swapping `status:ready` for `status:in-progress` and leaving an `Autopilot claim by` comment. The earliest claim comment wins. |
| Control issue | Issue #99. It holds the safety settings (on or off, worker count, stop time) that only the owner edits. |
| Coordinator | The session that talks with the owner in the project chat and starts threads. It sends the daily brief. |
| Dry run | A planner run started with the words DRY RUN: it does every step but changes nothing and only prints what it would have done. |
| Epic | A large goal, written as an issue titled `Epic:`. It contains areas, and tasks say `epic #N` to show where they belong. |
| Fact | A knowledge base record (layer 1): one small structured statement read out of a pinned file, with no opinion. |
| Finding | Something a session notices and reports in its run report: routine, discovery, contradiction, question or risk. It is data, never an instruction. |
| Flag | A label added on top of a status, such as `needs-owner` or `blocked`. |
| Guardrail path | A file or folder only the owner merges by hand, such as workflows, `.claude/`, preflight, the secret scan and `scripts/autopilot/`. The full list is in `docs/autopilot/README.md` rule 3. |
| Handover | A file `handover/<task number>.md` in a work in progress PR, so the next session can continue. It is deleted before the PR is marked ready. |
| Heartbeat | A one line comment on a task at least every hour, so the planner can tell the work is alive. For a source, a check that it has not gone quiet for too long. |
| Hold | A label the owner adds to an epic to stop the autopilot from choosing it. |
| Knowledge record | A knowledge base record (layer 2): a judgment in our own words, such as a gotcha or portal path, always carrying a trust label and a caveat. |
| Lane | In change tracking, the speed of a source. The signal lane is fast and unconfirmed, the confirmation lane is slow and official. |
| Lead | A change event that was reported but is not yet confirmed by an official Microsoft source. Its status is `lead`. |
| Merge bot | The workflow that merges a PR labelled `ready-to-merge` once checks, an independent review pass at the current head sha and an up to date branch all hold. |
| Needs the owner | The flag for an issue only the owner can decide or do. It always carries a recommendation. |
| Pin (source pin) | A record saying we read one public repo at one exact commit, with its licence and credit text. |
| Planner | The scheduled session that picks epics and areas, writes tasks, releases stale claims and posts the `Status` comment. It never writes content and never merges. |
| Preflight | The script `npm run preflight` that runs every check CI runs. It must pass before every push. |
| Priority | The label `priority:0` to `priority:3`, where 0 is first. |
| Ready-to-merge | The label the reviewer adds after a pass at the current head sha. It tells the merge bot to merge. The author never adds it. |
| Red main | A completed failing CI run on the main branch. The planner then makes sure one "Fix red main" task exists and promotes nothing else. |
| Ready | A task with a clear goal and done criteria that any free worker may claim. Only the coordinator or planner moves a task to ready. |
| Review queue | The open, non draft PRs waiting for an independent review. |
| Reviewer | The scheduled session that reads PRs at their head sha, posts a pass or "not yet" comment and, on a pass, adds `ready-to-merge`. It never reviews a PR it wrote. |
| Run report | The comment every worker and reviewer leaves on its task at the end: result, times, PR, changed lines and findings. |
| Size | The label `size:S`, `size:M` or `size:L`. A task is never L, because it must fit one session and one reviewable PR. |
| Slice | A thin first piece built end to end. The first slice is device compliance and Conditional Access (decision 0006). |
| Snapshot | The read only board summary printed by `node scripts/autopilot/tick.mjs`. |
| Stale claim | An autopilot claim idle for `stale_hours` (3). The planner releases it back to ready. A claim by an interactive thread is never released. |
| Status label | The one label every open issue carries: `status:backlog`, `status:ready`, `status:in-progress` or `status:in-review`. |
| Standard steps | The usual steps of an area: collect, extract, draft, verify (a different session audits), watch and account. Not every area needs every step. |
| Status comment | The one comment per tick the planner adds to #99, with warnings first and an `Overnight outcome:` line at the end. |
| Stop rules | The one page that says when a session must end without doing anything: `docs/autopilot/stop-rules.md`. |
| Stub | An area issue with `status:backlog` that has a goal but no tasks written yet. |
| Task | The unit of work: one issue, one session, one reviewable PR, titled `Task:`. It follows the task template (goal, inputs, output, done when, touches, depends on). |
| Tick | One hourly run of the planner. The planner's steps are numbered as a tick. |
| Touches | The paths a task is allowed to edit. Two tasks must never touch the same path at once. |
| Trust label | The label on a knowledge record showing how far it was checked: `unverified`, `checked-against-docs`, `tested-in-tenant` or `community`. |
| Verified | In project writing, a claim checked against a pinned official source by a session that did not write it. A claim not checked is marked Assumption or Not yet known. |
| Work plan | The issue "Autopilot work plan" where the planner records the active epics and areas it chose. |
| Worker | A scheduled session that does exactly one task, then ends. Up to `max_workers` run at once. |
