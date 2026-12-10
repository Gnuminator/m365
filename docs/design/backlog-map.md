# Backlog map: depth review, gaps and pushback

Written 3 Dec 2026 evening, after the owner said the backlog was "very surface level". This page records what the review found, what was added, and what we recommend not building. Decision 0012 holds the rule change. The scope map (`docs/design/scope.md`) still says what the project is. This page says how the backlog follows it.

Labels: **Verified** (counted from the issue list), **Assumption**, **Not yet known**.

## 1. Verdict on depth

The owner was right. Before this review (**Verified** from the issue list): 31 epics, about 130 area stubs, and 3 real task issues (#268 to #270) under them. Sixty older issues (#6 to #99) sat outside any epic.

After: 9 new epics (#278 to #286), 32 new areas, and 265 new task issues (#287 to #584). Each epic has a comment listing its areas and tasks. 48 tasks are `status:ready`, 10 are `needs-owner`.

Honest limit: only the ready tasks and the first tasks of each area are written to the full planner template. Later tasks have a goal, output and done when, but their Inputs and Touches say the planner fills them in. Sizes are guesses (**Not yet known**).

## 2. Gaps found

The coordinator's six gaps, then what else turned up.

| Gap | Where it lives now |
| --- | --- |
| Builds and releases | New epic #282: versioning, release gate, notes, deterministic build, deploy to the private preview host with rollback. Framework independent, so decision 0001 stays deferred |
| Verification | Epic #119 gets an audit ledger, a note template, an audit queue, an author-not-auditor check, a pass bar decision, a definition of tenant tested |
| Staying current | Epic #124 gets a feed probe, a source registry, a collector template, five collectors, heartbeats, hostile text tests, the lag measure and a matcher |
| Sparring process | New epic #284: idea form, verdict on every parked idea, decision template and index, 30 day review, cold challenge of the scope map |
| Monitoring | New epic #283: Actions minutes, usage ledger, failure issue, stuck PR list, run report format, weekly status note |
| Test tenant | Epic #152 gets two areas: tenant choice and hygiene, and test devices |
| A1 operating model, A2 autopilot, A4 record format had no epic | New epics #278, #279, #280 |
| Product renames (Azure AD to Entra ID and similar) would split records and break search | New epic #281: service list, alias table with sources, area tree, glossary |
| No contract between extractors and the part that writes records | Area under #110: extractor contract, runner, separate writer, test that extractors have no network |
| Repo and account security, wrong fact, takedown, leak, injection sighting | New epic #286 |
| Onboarding and runbooks | New epic #285 |
| Snapshot integrity and size | New area under #104: hash manifest, size limit check, fallback home |
| Staleness and dead link reports | New area under #178 |
| Accessibility had one stub | New area under #171 |
| Backups | #190 gets export, bundles, memory export question, destination decision, workflow, restore drill |
| Search and query | #168 gets index, search command, evaluation set and runner, MCP decision |
| Licence and attribution | #181 gets terms reading, attribution wording per licence, an automatic credits rule, disclaimers, launch checklist |

A finding worth the owner's attention: slice 1 is about device compliance, and compliance cannot be tested without a managed device. Nothing in the backlog covered that. Task for it: choose how to get a test Windows device (area under #152). Until then slice 1 can only reach "checked against docs", not "tested in tenant".

## 3. Pushback, in plain words

| Idea or item | What I recommend | Reason |
| --- | --- | --- |
| Write the six lifecycle tasks for all 130 knowledge area stubs now | No. One scoping task per knowledge epic instead | About 780 near identical issues, with sources unchecked for E5 to E7 and E9 and no extractors yet. The autopilot also works at most 12 ready tasks, so they would only be read. Decision 0012 |
| E12 Windows client and server (#264) | Proposed: fold client baselines into E3, drop server. **The owner chose "Keep everything" on 3 Dec: it stays its own epic, unchanged** | Largest area and least tied to the audience of admins and security engineers (Assumption). Objection recorded in decision 0012, overruled |
| E11 Copilot (#260) | Proposed: do not start before two other epics have run. **Kept as is by the owner** | Fastest changing, least stable docs, lookup sourced only. Its scoping note should still say what is stable enough to record |
| E9 Purview (#246) | Proposed: lookup only until a public source is found. **Kept as is by the owner** | The source check (task for #107) still answers where the sources are. Records would start at community trust |
| Reddit lane in staying current | Build nothing until the roundup match test (task under #129) shows what official pages miss | Reddit may not be reachable and terms are unread |
| MCP query server | Only if a plain search command fails the 30 question test | A command line search may be enough |
| Site framework | Keep deferred | Build, release and deploy tasks do not need it |
| Message Center (#65) | Keep deferred | Needs a tenant secret and the lab tenant first |
| Calendar file for the deprecation list | Parked, not written as a task | A table does the job |
| Accessibility tooling that adds dependencies | Wait | The first pass is a checklist and a contrast script with no new installs |
| Putting 40 decisions on the owner's list | Only 10 carry `needs-owner` now | The other 30 have a recommendation and a default in the body, and the planner adds the label when the area is active |

## 4. How the tasks were written

- Ready means: no open dependency, a full spec (inputs, output, done when, touches), and one PR. 48 tasks. Under the epics the autopilot may work on now (#104 and #119) that is about nine of them, below the cap of 12.
- Blocked tasks name their dependency as an issue number and carry `blocked`.
- `needs-owner` only when the task has no open dependency and priority 0 or 1. Each has a recommendation and a default.
- Tasks that change workflows, `docs/autopilot/` or `CLAUDE.md` are routine for the worker but the owner merges them by hand (label added by the reviewer as in the operating model).
- The autopilot only picks a task when its body says `epic #N` for an active epic. The old issues (#6 to #99) do not, so they stay out of the autopilot until a planner rewrites one deliberately (see the task "Attach the old issues to epics by comment" in epic #278).

## 5. What blocks what (the spine)

1. Slice 1 audit (#269) leads to fixing findings, then the pass bar decision, then everything that says "audited" (pages, checklists, the pilot room, the evaluation set).
2. Record id grammar, then the validator rule, then the candidate writer, then every extractor and the room claims list.
3. Extractor contract, then the runner, then the writer, then each extractor, then the first real run on the Conditional Access pages.
4. Service list, then the alias table, the module map and the area tree.
5. Source registry, then the feed probe results, then collectors, then the brief.
6. Lab tenant decision (#29) and a test device, then tenant tests, tenant export and teardown.

## 6. Where the old issues go

The old issues below #100 are not edited. Task `Attach the old issues to epics by comment` (epic #278) applies this table.

| Old issue | Belongs under |
| --- | --- |
| #6, #7, #46, #49, #50, #54 | #278 Operating model and board (#6 is closed as done, the rest are checked by a task) |
| #28 | #278 (needs the owner) |
| #9, #10, #11, #12, #13, #14, #15, #33, #45, #51, #52, #53 | #161 Play: escape rooms |
| #16, #29 | #152 Lab and tenants |
| #17, #18, #32 | #142 Checklists |
| #19 | #148 Recipes |
| #20, #35 | #134 Coverage meter |
| #21, #36, #59, #64, #65 | #124 Change tracking |
| #22 | #158 Tools |
| #24, #38 | #171 Site |
| #25 | #178 Quality |
| #26, #75 | #283 Monitoring |
| #30 | #175 Hosting |
| #34, #37 | #145 Guides |
| #56, #69 | #104 Sources |
| #58 | #280 Record format evolution |
| #60 | #110 Extraction |
| #61 | #119 Verification (spot checks) |
| #62 | #83 Slice 1 |
| #63 | #130 Brief and calendar |
| #73, #74, #79 | #279 Autopilot (#79 overlaps a new task, fold when picked up) |
| #76 | #190 Backups |
| #77 | #186 Security of ingestion |
| #78 | #168 Query path |
| #40 | #278 |
| #120, #121 | Areas under #119. Tasks #269 and #268 already cover them |

## 7. New epics

| Epic | Issue | Area in scope.md |
| --- | --- | --- |
| Operating model and board | #278 | A1 |
| Autopilot and unattended operation | #279 | A2 |
| Record format evolution and migrations | #280 | A4 |
| Taxonomy and identifiers | #281 | A27 |
| Builds, releases and deployment | #282 | A28 |
| Monitoring, cost and agent observability | #283 | A29 |
| Sparring and decision process | #284 | A30 |
| Onboarding and runbooks | #285 | A31 |
| Repo and account security, incident response | #286 | A32 |

## 8. Known problems with this backlog

- Decision numbers collide: 0010 is claimed twice (secret scan and pin source status, PR 275) and PR 468 also adds 0011. The decision numbering check (task in #278) is there to stop this. This page uses 0012, the next free number at the time of writing.
- Several tasks cite file paths that do not exist yet. Planner step 7 should check paths before promotion.
- Tasks that need a lab tenant or a test device wait on issue #29 and the device decision.
