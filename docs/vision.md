# Vision (living document)

Owned by Claude, at the owner's request. Claude keeps it current, proposes additions, and says what it thinks of them. The owner can overrule or veto anything here. It is allowed to be bigger than what we will build soon. What is scheduled lives on the board, what is agreed lives in `docs/decisions/`. This file is where the bigger picture lives so that it is not lost.

Started 3 Dec 2026. Labels: **Agreed** (the owner decided), **Proposed** (Claude suggests, not yet agreed), **Idea** (parked, no commitment). Unknowns are marked Assumption or Not yet known.

## 1. What this is

A verified, always current, private-first knowledge base of Microsoft cloud and endpoint knowledge, built so that anything useful can be made from it: guides, baselines, checklists, tools, practice rooms, a tutor, and a weekly brief of what changed. Where Microsoft Learn is the manual, this is the working admin's version: checked against sources, tested where we can, written in plain words, kept fresh, and honest about how far it can be trusted. **Agreed:** the knowledge base is the product, everything else is a product on top of it.

## 2. Who it is for

**Agreed:** working Microsoft admins and security engineers first, exam candidates second. The owner is the first reader. A friend preparing for exams is the first test of the second audience.

## 3. What makes it different (principles)

1. **Every fact has a source and a credit.** No fact enters without one. **Agreed in practice** (record format, decision 0005).
2. **Trust is visible.** Checked against docs, tested in a tenant, or community, never an unlabelled "this is correct". **Agreed** (content model).
3. **Original words.** We link, extract facts and structure, and write our own text. We do not copy Learn pages or other sites' expression. **Agreed.**
4. **Doing beats reading.** People learn by doing, so products end in something the learner does (a room, a lab task, a tool). **Agreed.** Play is backlogged until the base exists.
5. **Fresh by design.** Changes are tracked automatically, in two lanes: fast signals labelled unconfirmed, official pages confirming. **Agreed** (design in `change-tracking.md`).
6. **Claude pushes back.** Weak ideas get challenged with reasons. **Agreed.**
7. **Private first, verified before public.** Nothing public or paid without the owner's yes. **Agreed.**

## 4. What it will not be

- A copy of Learn or anyone's blog. (**Agreed**, licence and originality.)
- Dependent on any single tenant, device or person. The test tenant is for testing and learning only, a self-hosted machine is optional. (**Agreed** for the tenant, **Proposed** for the machine.)
- A pile of unreviewed AI text. If we cannot check it, it is labelled or left out.

## 5. The shape, from the bottom

```
Sources (public repos, official pages, feeds, lookups, tenant tests)
   -> Records (source pin, fact, knowledge, change event)
      -> Products (guides, baselines, checklists, rooms, tools, tutor, brief)
         -> Readers (the owner, peers, a friend, later the public)
```

Every layer is built to be re-run: new source pins refresh the facts, changes flow through, products cite records, and a product goes stale when a record it cites changes.

## 6. Ladder of products

Ordered by how directly they come from the knowledge base. Status is honest.

| Product | What it is | Status |
| --- | --- | --- |
| Weekly change brief | New, changed, deprecating, action required, with confirmed and unconfirmed kept apart | **Agreed**, design done, build soon after the first collector |
| Deprecation calendar | Everything retiring, dated, with what replaces it | **Proposed** (part of the brief) |
| Knowledge pages and baselines | Verified pages per area, tenant and device baselines, Defender sanity checks | **Agreed** direction, first slice pending |
| Guides | Click by click portal walkthroughs, with screenshots from our own trial tenant | **Agreed** direction, later |
| Recipes | Tested automation: Key Vault, OIDC and workload identity, PowerShell, Graph | **Agreed**, later and risky, only after testing |
| Tenant setups | Ordered blueprints across services | **Idea** until guides exist |
| Tools | Error code lookup, token decoder, header and DNS checkers, generators | **Agreed**, backlogged |
| Practice rooms (Play) | Original escape rooms: find, fix, prove, with honest trust labels | **Agreed**, backlogged. Method written |
| Tutor | An agent that teaches from the knowledge base, tailored to a person's level, ending every lesson with practice | **Agreed** as a direction, late |
| Ask the knowledge base | A query path (search first, an MCP server later) so any agent or person can ask it | **Agreed** direction, decided after the first slice |

## 7. Parking lot: "more"

The owner likes more. This is where ideas wait, with Claude's view. None is scheduled. Claude revisits the list at the end of each planning stretch and says which have become worth doing.

| Idea | Why it might be worth it | Claude's view | Needs |
| --- | --- | --- | --- |
| Coverage meter: share of Learn areas and exam objectives covered and verified | Makes "all of Learn" a number and shows progress | **Proposed**, cheap, do early (issues #20, #35, #71) | Counts from table of contents |
| Source scorecard: which sources are early, right, late, wrong, from the measured lag | Replaces opinion with data about who to trust | **Proposed**, falls out of change tracking | A few weeks of data |
| Exam maps: which records serve which objective, study paths | Serves the second audience | **Idea**, after coverage exists | Exam objective lists |
| Scenario library: real failure stories, anonymised, from the owner and community | Best source for rooms and baselines, and a rich knowledge layer by itself | **Proposed** as part of the knowledge layer | The owner's stories, a curation rule |
| Tenant diff tool: compare a tenant's settings against our baselines | Natural step from baselines to action | **Idea**, risky (tenant sign in), ask first | Tenant tier decision |
| Learning log for a friend: progress, gaps, next lessons, kept by the learner | Makes the tutor useful over time | **Idea**, part of the tutor | A privacy rule |
| Public site | Reach, feedback, credibility | **Idea**, only after verified content and licence checks | Launch decision, Microsoft terms, trademark check |
| Community error reports | Readers flag wrong facts | **Idea**, needs a public surface first | A site |
| Multi language | The owner writes in more than one language | **Idea**. Assumption: English first and only | A reason |
| Video or gifs for guides | Learning by watching | **Idea**, far backlog, host to choose | Storage choice |
| Other Microsoft clouds and regions (government, China operated) | Different behaviour and endpoints exist | **Idea**, scope note only. Scope is Microsoft only, not every Microsoft cloud | A reason |
| A research-agent view: "what changed that affects my baseline" | Closes the loop between change tracking and baselines | **Proposed**, falls out once both exist | Baselines, change feed |

### Added 3 Dec (evening), from the scope work

| Idea | Why it might be worth it | Claude's view | Needs |
| --- | --- | --- | --- |
| Source health page: for every source, live, closed to contributions or retired, with the last date we saw it live | Turns the retiring repos problem into one visible table, and tells a reader how old a fact's source is | **Proposed**, cheap, comes with the source pin status field (`docs/research/retiring-docs-angle.md`) | Pin schema change |
| "Retired source" archive of facts | Facts from repos that vanish stay useful, labelled with last verified date. Possibly the only place such facts survive in structured form | **Proposed**, falls out of snapshots plus records. Value rises as Microsoft closes repos | Snapshot home (#81) |
| Deprecation radar by tenant feature: map retirements to the settings an admin actually has on | Makes the brief personal, not just a list | **Idea**, needs a tenant diff first, which is risky, so later | Tenant tier decision |
| Fact accuracy leaderboard per extractor | Shows which extractors to trust and where to spend audits | **Proposed**, falls out of the audit work (A7 in `scope.md`) | First audit numbers |
| Exam objective to record mapping | The friend and exam audience gets a study path | **Idea**, only after the coverage meter. Do not start before | Exam objective lists |
| A "why this is wrong" page: documented docs conflicts we find (for example two Entra pages disagree on Authenticator registration) | Genuinely useful to admins and unique to a verified base | **Proposed**, already happening in slice 1, just needs a home | A knowledge record type tag |
| A self-hosted machine as an independent link checker for Learn | Learn is blocked in the cloud sandbox, a machine on a normal network is not | **Idea**, small, but a self-hosted machine is not a dependency by decision. Only as optional | Host status unknown |

## 8. How this document is kept

- Claude updates it at the end of each planning stretch and when a decision lands, and adds a line to the log.
- A change from Idea to Agreed needs the owner's word, recorded in `docs/decisions/` if it changes direction.
- Claude may add ideas on its own and must say what it thinks of each, including "not worth it" when that is the honest view.
- If something here disagrees with a decision record, the decision record wins and this page is wrong.

## 9. Log

| Date | Change |
| --- | --- |
| 3 Dec 2026 (evening) | Scope map written (`docs/design/scope.md`), retiring docs angle written, seven ideas added to the parking lot |
| 3 Dec 2026 | Started. Product named as the knowledge base. Audience, scope, backlog of Play and Tools, change tracking, push back rule and licence rule recorded as Agreed. Parking lot started |
