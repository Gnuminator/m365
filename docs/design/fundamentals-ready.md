# Fundamentals ready: what must be true before building starts

Written 3 Dec 2026. The owner's rule: no building until he and we agree the fundamentals are in place. This is the checklist for that agreement. It lists what has to be true, where each item stands, and who has to move it. When every line is Done or deliberately Deferred, and the owner says so, building starts. It builds nothing itself.

Status words: **Done** (we checked it), **Open** (we can do it, no decision needed), **Needs the owner** (his answer or action is required), **Deferred** (not needed before building, with a reason).

Labels in the notes: **Verified**, **Assumption**, **Not yet known**.

## How to read this

The owner likes to figure out as much as possible in the first days and then build, and expects the project to grow far past today's picture. So "ready" does not mean "complete". It means: the direction is chosen, the facts we build on are trustworthy, the way we work holds up without him watching, and the first slice can start without us guessing. Everything else can be added while building. The living vision doc (`docs/vision.md`) holds the "more" that is not needed to start.

## 1. Direction

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 1.1 | The product is named: a verified Microsoft knowledge base. Rooms, tools, guides and a tutor are products on top | Done | The owner agreed 3 Dec |
| 1.2 | Audience chosen | Done | Working admins and security engineers first, exam candidates second |
| 1.3 | Scope chosen | Done | Microsoft only |
| 1.4 | Play and Tools parked | Done | In backlog with their method docs kept |
| 1.5 | First slice chosen | Done | The owner approved device compliance plus Conditional Access on 3 Dec, decision 0006 |
| 1.6 | What "public" means is decided | Deferred | Repo stays private until a launch decision. Nothing needs it to start |

## 2. Sources and licence

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 2.1 | We know which sources can be bulk loaded | Done | S1 and S10 results: Entra docs, Graph metadata, PowerShell, Azure PowerShell and Azure CLI docs are public and clonable. Intune (`memdocs`) and Defender (`defender-docs`) could not be cloned from sessions or from Actions (Verified, `docs/research/s1-clone-test.md`) |
| 2.2 | We know whether Intune and Defender docs repos are really private | Done in effect | Not reachable at the Microsoft address (Verified). Their text is saved from public forks pinned to Microsoft sync commits (`docs/research/learn-retirement-routes.md`). The owner's logged out check (issue #69) would only confirm the reason |
| 2.3 | The licence rule is written | Done | Repo files under their stated licences are source material. Rendered Learn pages and connector output are for lookup and verification only. Credit text lives on every source pin |
| 2.4 | Licence files are actually read | Done | Read at the pinned commits (slice 1). Entra: README says CC-BY-4.0 for docs, `LICENSE` file is plain MIT, `LICENSE-CODE` is MIT. Both allow copying with credit, so we keep attribution and record both on the pin. The Graph docs repo has two contradicting licence files and is not used (decision 0007) |
| 2.5 | Microsoft trademark and screenshot terms known | Open, low urgency | Needed before anything public. Not needed to start |
| 2.6 | The Learn MCP connector is tested for spot checks | Open | Issue #61. Its use is limited to lookup and verification |
| 2.7 | A 50 page sample of Learn showing how much is public | **Needs the owner** | The research sandbox cannot reach Learn. Needs a run from his computer or a host allowed through (issue #69) |
| 2.8 | Where a private text snapshot lives | Done | Private repo `Gnuminator/m365-docs` (m365-docs PR 1, issue #81 closed) |
| 2.9 | Fast lane sources chosen | Done | A starter set of 12 is in `docs/research/news-sources.md`. Reddit likely cannot be automated, YouTube is feed only |
| 2.10 | The fast lane feed addresses are real | Open | Most were blocked in the sandbox, so addresses are assumptions. Someone must fetch each from an unrestricted machine (any machine on a normal network) before relying on them. Small task |

## 3. Structure

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 3.1 | The content types and trust levels are defined | Done | `docs/design/content-model.md`, decision 0002 |
| 3.2 | The knowledge base record format exists and is checked in preflight | Done | Four records (source pin, fact, knowledge, change event), schemas in `content/schema/`, decision 0005 |
| 3.3 | The format survives real data | Open | The samples are placeholders. The first extraction run is the real test. Revisit if one file per record breaks at scale (Assumption it holds for the first slice) |
| 3.4 | How anyone queries the knowledge base | Deferred | Index and search script first, MCP server later (issue #78). Decide after the first slice, when a record is real |
| 3.5 | Guide and Checklist schemas | Deferred | Needed when the first product is built, not before (issue #32) |
| 3.6 | Site framework | Deferred | Needed when there is something to show (issue #38). The knowledge base does not depend on a site |

## 4. Quality

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 4.1 | A fact cannot enter without a source and credit | Done | Enforced by the record validator |
| 4.2 | Independent review is the rule and is recorded | Done | Review comment naming the head sha, merge bot merges when it matches. In use |
| 4.3 | Trust labels are defined | Done | Checked against docs, tested, community |
| 4.4 | A way to measure how good extraction is | Open | After the first run, sample records against their sources and count wrong ones. First real accuracy number. Set the pass bar then, not before |
| 4.5 | A person who can spot wrong facts | Done in principle | The owner has strong past endpoint experience, weaker on Azure. Labels are stricter where he cannot vouch. Not a blocker |
| 4.6 | Ingestion is safe from untrusted text | Done | Rule written in `docs/design/ingestion-safety.md`: readers hold no write tools, writers never read raw text. Enforcement per collector is a review item |

## 5. Staying current

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 5.1 | The design exists | Done | `docs/design/change-tracking.md`: two lanes, fast signals labelled "reported, not yet confirmed", official pages confirm, lag measured per source |
| 5.2 | A collector works on one real source | Open | Issue #59. Build item, not a fundamentals blocker, but it should run once by hand before we call this ready, to prove the shape |
| 5.3 | We know the lag of official pages | Not yet known | The owner's estimate is about a month. We measure it from the first weeks of data |
| 5.4 | The owner's trusted blogs and authors named | Done | In the starter set. More can be added any time |

## 6. How we work

| # | What must be true | Status | Notes |
| --- | --- | --- | --- |
| 6.1 | Roles, decision tiers, push back rule | Done | Shared operating model, plus the decision record. The push back wording is waiting for his OK |
| 6.2 | Merging works without the owner | Done | Merge bot installed in both repos. It refuses changes to the operating model, CLAUDE.md and workflows, which go to the owner |
| 6.3 | Preflight and CI exist | Done | `npm run preflight`, CI on every PR |
| 6.4 | Overnight operation design | Done, running | Decision 0008: the autopilot runs tonight with 2 workers under control issue #99 until Saturday 06:00 UTC+1. D4 (merge bot) is done. Still his: D5 (Learn connector stays off for scheduled runs) and merging claude-workspace PR 5 (issue #72) |
| 6.5 | Usage rules | Done | Few parallel threads while planning, wide runs saved for build week, planner pauses at 80 percent of the weekly budget |
| 6.6 | Project memory is current | Done | Maintained by the coordinator and threads |
| 6.7 | The board matches reality | Open | Labels tidy (issue #50) |
| 6.8 | Engineering questions answered (orchestration, PR pipeline, CI, build tooling, performance, infrastructure, self-hosting) | Done as a position | `docs/design/engineering-questions.md`: each marked needed now, later or not needed, with a reason. The owner can overturn any |

## 6a. One line decisions for the owner (3 Dec update)

Each has a recommendation. None blocks the first slice.

| Item | Decision | Recommendation | If no answer |
| --- | --- | --- | --- |
| 2.2 | Optional: open the memdocs and defender-docs addresses logged out and say what you see (issue #69) | Low priority. The text is already saved from forks, this only confirms why the originals are unreachable | We treat both as private (Verified unreachable) |
| 2.7 | Run the 50 page Learn sampler from your computer (issue #69) | Yes, but after the first slice has a measured accuracy, it is not urgent | Coverage stays "not measured" |
| 2.8 | Done: the private repo `Gnuminator/m365-docs` holds the snapshot (m365-docs PR 1, issue #81 closed) | Merge m365-docs PR 1 when ready | Snapshot also stays in the project shared folder |
| 6.4 | Finish the overnight design answers (issue #72): D5 and the claude-workspace PR 5 merge | Keep the Learn connector off for scheduled runs (D5) and merge PR 5. The autopilot already runs tonight with 2 workers (decision 0008), the planner may recommend 4 on Friday morning | The connector stays off, the shared rule changes in PR 5 stay unmerged |

Items we can close with no one: 2.10 (fetch each feed address from an unrestricted machine) is now a backlog stub under the change tracking epic. 5.2 and 3.3 close when the first slice records are audited.

## 7. The first slice

Decided by the owner on 3 Dec: choice A, see `docs/decisions/0006-first-slice-compliance-and-conditional-access.md`. The facts that led here:

- **Choices:** (A) device compliance plus Conditional Access first, then broad endpoint management; (B) broad endpoint management (Intune, compliance, Defender for Endpoint) first as he chose earlier.
- **Facts for A:** the Entra docs repo (1.1 GB for the docs folder, Verified) and the Graph OpenAPI both clone. Compliance and Conditional Access sit inside the topics he listed (device configuration, compliance, endpoint security policies, Conditional Access integration). It bridges identity and endpoint, so both halves benefit.
- **Facts against B at the start:** Intune and Defender docs repos could not be cloned (Verified), so bulk sourcing is not available and the trust labels start weaker. Lookups and community sources can still fill it in.
- **Recommendation:** A first. If he picks B, we do B and accept slower sourcing and stricter labels.
- **Default if no answer:** A, because it is the only one with a working bulk source.

## 8. What "ready" means in practice

Building starts when:

1. Every line above is Done or Deferred, except the items marked **Needs the owner**, which have an answer or an agreed default.
2. The owner says "ready".
3. The first build list is agreed. Proposed, in this order, after the slice choice: first trials already in the backlog (#59, #60, #61, #64), the first area stubs from the Learn table of contents (#71), then the first area through the pipeline (collect, extract, draft, verify, watch, account), as laid out in the unattended operation design.

## 9. Not ready yet, and what would make it ready

Items 2.7 and the D5 and PR 5 part of 6.4 are on the owner (1.5 is done, and he told us to start the first slice, so building of that slice has begun). Items 2.10, 3.3, 4.4, 5.2 and 6.7 are ours and none needs a decision (2.4 and 4.6 closed on 3 Dec). The whole project is mapped in `docs/design/scope.md` and the backlog follows it (decision 0009). The shortest path to ready: the owner answers the slice question and checks the two repo addresses, we do the Open items.
