# Fundamentals map: what the M365 hub needs before it starts creating

Written 3 Dec 2026 after the owner said the project still lacks about 80 percent of its fundamentals. This map checks that feeling area by area: what exists, what is missing, who decides, and in what order to build. Escape rooms get the deep treatment in `docs/design/room-method.md`. The knowledge base, tools and sourcing options are in `docs/design/knowledge-base-and-tools.md` (written after the owner widened the question). Staying current, following blogs and feeds, and a personal tutor for a friend are in `docs/design/staying-current-and-tutor.md`. Everything else is lighter on purpose. Process that applies to every project lives in the shared repo, `Gnuminator/claude-workspace`, `docs/fundamentals-map.md`.

This is a plan. It builds nothing. A parallel thread is reviewing whether the existing foundations work; this map does not repeat that and assumes what it finds will be folded in.

**Revision 2, 3 Dec 2026, after the owner's answers (section 3.0).** The knowledge base is now the project's product. Play (escape rooms) and Tools are backlogged: their method docs stay as ready reference, and nothing in them is scheduled until the knowledge base has its first slice. Where sections 2.3 (rooms), 2.9 (tools) and 4 still mention rooms and tools as early work, section 3.0 and the revised sequence in section 4 win.

**Revision 3, 3 Dec 2026 (afternoon), three facts that weaken the endpoint first plan.**
1. The owner's endpoint management knowledge was described as strong earlier and as not current later. Both can be true, but "the owner can verify it" is no longer a safe reason to start there.
2. Other threads report that the Intune (`memdocs`) and Defender (`defender-docs`) docs repos cannot be cloned and that Microsoft is retiring many public docs repos by end of 2026 (issues #67 and #68, not verified by me). The Entra docs repo and the Graph metadata repo do clone. So endpoint management is the worst sourced of the candidate slices and identity is the best.
3. Official "What's new" pages lag releases by about a month (his experience), so community sources are the early signal. See `change-tracking.md`.

My recommendation, as a pushback on my own earlier advice and on the endpoint first choice, for him to decide: start with **device compliance and Conditional Access**. It is inside his stated list (device configuration, compliance, endpoint security policies, Conditional Access integration), it is the bridge between endpoint management and identity, and its bulk sources are the ones that work (Entra docs repo, Graph OpenAPI). Intune specific detail comes from Learn lookups, community sources and test tenant tests, labelled stricter. Broad endpoint management follows as slice 2. If he prefers endpoint first anyway, that is his call, but the sourcing is harder and the trust labels will be weaker at the start.

**Revision 5, 3 Dec 2026, the first slice is decided.** The owner approved device compliance plus Conditional Access first, with broad endpoint management as slice 2 (`docs/decisions/0006-first-slice-compliance-and-conditional-access.md`). Wherever sections 2 and 4 below still say "endpoint management first, then identity", this decision wins.

**Revision 4, 3 Dec 2026 (evening), what other threads have merged since.**
1. The clone test (S1, `docs/research/s1-clone-test.md`) is merged. Entra docs and Graph metadata clone in sessions and in GitHub Actions. `memdocs` and `defender-docs` cannot be cloned in either place, so Actions does not fix the private repos. The owner logging out and opening both addresses is still the open check (issue #69).
2. The knowledge base record format is merged (`docs/design/kb-record-format.md`, decision 0005): source pin, fact, knowledge and change event, with schemas and a validator in preflight. The Change Event record in `change-tracking.md` should be read together with it, and where they differ the record format wins.
3. The news source list is merged (`docs/research/news-sources.md`): 12 starter sources for the fast lane. Reddit likely cannot be automated and YouTube is feed only.
4. The overnight operation design is a draft in claude-workspace (PR 5, decision 0003). Nothing is switched on. The owner's answers D1 to D5 are in issue #72.
5. The readiness checklist is `docs/design/fundamentals-ready.md`, the "do we need it" answers are `docs/design/engineering-questions.md`, and the living vision is `docs/vision.md`.

Labels: **Known** (checked in the repo), **Assumption** (we believe it, not verified), **Not yet known** (needs an answer). Sizes are not estimates in days, because we have no velocity data yet.

## 1. The honest answer to "are 80 percent of the fundamentals missing"

Partly. What exists is real and good: a content model with ten types and trust levels, an operating model, a board of 30 issues, a working room engine with five rooms, a validator, CI and a branch cleanup. What is missing is mostly different in kind. It is not more machinery. It is answers to five questions the machinery assumes:

1. **Who is this for, and what does success look like?** Not yet known. Everything else (tone, difficulty, what to build first, whether to launch) depends on it.
2. **How do we know a piece of content is true?** The content model defines labels. Nothing yet runs the checks, and no existing content has been audited.
3. **How do we know a room or guide works for a human?** No human has used any of it.
4. **Where does new knowledge come from, in a repeatable way?** One source of ideas today is the owner, and the rest is whatever an agent remembers, which is the thing we cannot trust.
5. **What may we say, show and reuse?** Microsoft's name, screenshots, Learn text, the terms of any tenant provider. Nobody has checked.

So: the structure is about right, the evidence and the answers are what is missing. The sequence in section 4 fixes that before volume.

## 2. Area by area

For each area: what exists, what is missing, who decides, and the build order slot (section 4). "Us" means we decide under the operating model's tiers and tell the owner after. "the owner" means ask first.

### 2.1 Audience and purpose (new, not yet an area)

- Exists: a vision message and the memory note that the owner wants everything Microsoft in one place. Repo private until any launch.
- Missing: a written statement of who reads this, why they come, and what they should leave able to do. Without it we cannot choose difficulty, depth, tone or what to build first.
- Candidates (Assumption, none checked): working Microsoft admins and security engineers like the owner, exam candidates, beginners, the owner alone as a personal reference.
- Who decides: **The owner** (decision D1).
- Slot: 0.

### 2.2 Legal, licence and tenant terms (missing area)

- Exists: a "not affiliated" idea from the reference research, content-model notes that screenshot and Learn reuse terms are Not yet known, content license parked.
- Missing: Microsoft trademark and content reuse terms (use of the name, logos, screenshots), a disclaimer wording, attribution rules for Learn links, and the question of the test tenant. Update 3 Dec: publishing is not a problem, and the demo tenant may be used for testing, demos and gathering information but the project must not depend on it. That is his understanding, not a policy we have read (Assumption). Still open: Microsoft trademark and screenshot terms.
- Risk if skipped: low while the repo is private, high at launch. A clash with a tenant provider's terms is serious and cannot be repaired by a PR.
- Who decides: **The owner** (decision D2: check, before anything public and before tenant use). Us: draft the questions to ask and the disclaimer.
- Slot: 0 (asking costs little, and the answer shapes the tenant and media plans).

### 2.3 Escape rooms

Full detail in `docs/design/room-method.md`. Summary:

- Exists: engine, four puzzle types, five rooms plus a tutorial, structural validator, solver style engine tests.
- Missing: design method (now drafted), brief template, claim ledger, difficulty rubric, scenario source loop, five check verification, AI and human playtest, time calibration, trust badges, engine features (evidence gate, consequences, clock).
- Existing rooms are unverified and unplayed. Estimated minutes are guesses.
- Who decides: us for method and tests; the owner for story intake, playtesters.
- Slot: method adopted 1, pilot on the five existing rooms 2, new rooms after.

### 2.4 Guides (click by click)

- Exists: Guide fields in the content model, three pilot guides planned (issue #34, blocked by the validator).
- Missing: Guide schema and validator (#32), a guide brief (what to write before writing), the research method for portal paths (Learn pages change; portal UI is not in Learn), a capture routine, and the tenant. Without the tenant a guide stops at "Checked against Microsoft docs".
- Method, light: brief, source fact sheet from Tier 1 pages, draft, claim check (same ledger idea as rooms, per step), then tenant test when available, then screenshots from that run only.
- Who decides: us for method. The owner for the tenant (D2, #29).
- Slot: schema 3, three pilots 5.

### 2.5 Recipes (Key Vault, OIDC, workload identity)

- Exists: Recipe fields including `runs` and `secretsPolicy`, a rule that a recipe cannot publish untested, issue #19 (blocked).
- Missing: a place to run them safely. Real Azure and Entra changes cost money or change tenants, so this needs a separate subscription and tenant (#29, ask first). Also a secret scanning check in preflight, a lint step for PowerShell and Bicep, and a safe cleanup procedure (tear down what the test created).
- Risk: highest of all types. A wrong recipe can leak a secret or open a tenant. Treat as last to publish.
- Who decides: the owner for the subscription and spend; us for the rest.
- Slot: after the tenant, not before 6.

### 2.6 Checklists (tenant baselines, Defender sanity checks)

- Exists: Checklist fields, issues #17 and #18.
- Missing: a rule for where each item comes from (Microsoft security baselines, secure score recommendations, CIS and other frameworks, the owner's practice), and for how to avoid copying a framework's text. Also a severity scale and wording for "good" and "bad" states that can be checked by someone reading a portal.
- Check: each item must link to a Guide that shows how to check, or says so if none exists.
- Who decides: us. The owner should review the first baseline, because it is the type closest to the owner's practical experience.
- Slot: schema 3, first checklist 5 (the best pilot after rooms, since it needs no screenshots).

### 2.7 Setups and Paths

- Exists: types and fields.
- Missing: nothing to build until Guides, Recipes and Checklists exist. They are compositions.
- Slot: late (7).

### 2.8 Learn: Explainers and coverage of Microsoft Learn

- Exists: coverage idea (content model 6.1), issues #20 and #35.
- Missing: the count. Not yet known how many exam objectives or Learn modules we are talking about. First job is to count so that "all of Learn" becomes a number. Also a decision on what coverage means: linking and adding our own value, never copying. Also which exams matter (depends on audience, D1).
- Who decides: the owner picks which exams and products matter (comes out of D1). Us for the method.
- Slot: count in 3, matrix in 4.

### 2.9 Tools (browser based)

- Full options (families, risk tiers, verification, idea sources, first tools) are in `docs/design/knowledge-base-and-tools.md`.
- Exists: parked type "Tool" in the content model, issue #22.
- Missing: a decision whether Tools are a content type at all. Each tool is code, so it needs its own tests, privacy review (a token decoder must run only in the browser and send nothing) and accessibility. A first tool is a good test of the framework decision.
- Who decides: the owner wants "tools" (original message). We decide which. Build order is after the framework trial.
- Slot: 6.

### 2.10 External knowledge ingestion (blogs, Reddit, release notes)

- Exists: Note type, Source type, rule that Reddit is manual curation, issue #21.
- Missing: the pipeline. Which feeds (Microsoft release notes, Tech Community, Microsoft 365 roadmap, named blogs), how often, how they land (a weekly digest issue, not content), how a human or an agent turns an item into a Note, how we mark an item contradicted. Plus the trial of source change detection (#36) and a way to handle terms of use per site.
- Principle: ingestion produces candidates and flags, never published content. A human or an audited lane promotes a candidate.
- Who decides: us for the pipeline; the owner for which outside sources to follow beyond Microsoft's own.
- Slot: trial 3, digest 5.

### 2.11 Media (screenshots, gifs, video)

- Exists: rules, decision (screenshots in repo, video far backlog).
- Missing: an actual capture routine and a redaction check that is checkable (a script that flags emails, GUIDs, IP addresses in images is hard; a human or an agent looks at each one). Trial of automated capture (#37, blocked on a tenant). Alt text rules are in the model.
- Who decides: us. Licence question sits in 2.2.
- Slot: with the tenant, 6.

### 2.12 Site, user experience and design system

- Exists: a static prototype with Play, Learn and Tools nav, hash routing, a stylesheet, framework decision deferred (0001), trial queued (#38).
- Missing: information architecture (how do 10 content types appear to a visitor: by service, by task, by role, by exam?), a design system (colors, type, spacing, components, light and dark), a search approach, how trust labels and staleness banners look, navigation for hundreds of items, empty and error states, and mobile layout. Design comes after the framework trial and the audience decision, because both change it.
- Who decides: us (tell after). The owner chooses between mockups when they exist, since look and feel is taste.
- Slot: framework trial 4, IA and design system 5.

### 2.13 Hosting and preview

- Exists: plan (a private host, a private VPN or access login, a subdomain), issue #30 (needs the owner).
- Missing: the actual preview. Nothing is served yet. Not yet known: host model, spare capacity.
- Who decides: the owner (ask first, touches live DNS).
- Slot: not blocking. The static site can be developed without it. Do it when there is something to show (after pilots).

### 2.14 Accessibility

- Exists: issue #24 (mobile and accessibility pass), text only rendering in the engine (no HTML injection), alt text rule for media.
- Missing: a target. Assumption: aim at WCAG 2.2 level AA. Not yet known: any scan result. Also keyboard play for drag and drop (a common failure), color contrast, reduced motion, and text alternatives for gifs and video.
- Who decides: us.
- Slot: automated scan with the browser test 3, design system includes it from the start 5.

### 2.15 Quality and freshness

- Exists: trust levels, review intervals, freshness check issue (#25), validator.
- Missing: the checks do not run yet. Also: a "report an error" path for visitors (even a link to an issue form), a severity scale for wrong content, and an owner for the weekly overdue list.
- Who decides: us.
- Slot: validator extension 3, freshness job 5.

### 2.16 Test environments (the lab)

- Exists: decision to use a demo tenant; issue #29.
- Missing: everything about the tenant is Not yet known (when, licences). Also a lab hub guide: where and how to test safely (this is itself a requested content item, issue #16). Also the rule that a production tenant is never used for screenshots.
- Who decides: the owner (D2 and #29).
- Slot: not blocking until slot 6. Docs only content can proceed.

### 2.17 Project security and privacy

- Exists: rules against secrets and real tenant data in content.
- Missing: a secret scan in preflight, a rule for what the AI agents may fetch and from where, a statement on analytics and cookies (none by default, Assumption), a rule for handling a leak.
- Who decides: us. The owner if analytics are ever wanted.
- Slot: secret scan 3.

### 2.18 Metrics

Two kinds, kept separate.

- Content health: items by type, status and trust level; stale percent; unsupported claims found per audit (a measure of agent drafting quality); coverage against the objective count.
- Learning and use: for rooms, finish rate, median time and hint use from playtests (section 7 of the room method). From visitors: Not yet known and a privacy decision, deferred to launch.
- Project health: PRs per week, time from issue to merge, audit findings per PR, CI failures, usage spent per merged item.
- Exists: nothing automated.
- Missing: a weekly status note that prints the first and third kinds from GitHub data (issue #26).
- Who decides: us. The owner chooses whether visitor analytics is ever allowed.
- Slot: weekly status 4.

### 2.19 Agent roles and self-continuing workflows (shared repo)

Covered in the shared repo's `docs/fundamentals-map.md`. In short: roles exist on paper, two agents and three skills exist in the plugin, and the researcher, playtester, curator, planner and sentinel roles plus their skills are missing. Scheduled runs depend on what the plan allows (Not yet known).

### 2.20 Usage management

Covered in the shared repo. For this project: the owner has spare usage until about 10 Dec 2026. The cheap long term lesson is to spend it where it compounds, which is the method, the checks and a few verified pilots, not volume.

## 3. What the owner must decide, and what we decide

Few decisions are truly the owner's. Each has a recommendation, the facts behind it, and a default if there is no answer.

### 3.0 The owner's answers, 3 Dec 2026

| Question | The owner's answer | What it changes |
| --- | --- | --- |
| D1 Audience | Working admins and security engineers first. Exam candidates second. The exam idea came from a friend who asked him two questions and he thought Claude could spar with the friend better than he can | Confirmed. Learn coverage and the tutor follow the knowledge base, they do not lead it |
| D2 Tenant terms | Publishing is not a problem. The test tenant can be used for testing, demos and gathering information. The project must not depend on it, and it must not be used as the actual material of a commercial product | The tenant plan holds with a limit (below) |
| D3 Playtesters | He will play the rooms himself, later. He is very good at endpoint management and weak on Azure | Playtesting waits. His strengths shape which slices he can review (below) |
| D4 Room idea time | Not answered. Play is backlogged | Parked |
| Scope | Drop Play to the backlog. Focus on the knowledge base as the product. Tools and Play come after | Sequence in section 4 is reordered |
| First slice | Endpoint management first, because he can verify it | Superseded: the owner approved device compliance plus Conditional Access first, endpoint management as slice 2 (decision 0006) |
| Vendor scope | Microsoft only | Confirmed |
| test tenant facts | OK to record facts verified in the test tenant, as "tested on date" | Confirmed. The product itself still must not depend on the tenant |
| Staying current | He will not check changes himself. Wants it automated: what is new, deprecating, action required, changes. Example: monthly Reddit "what's new in M365" roundups | In depth design in `docs/design/change-tracking.md`. Reddit stays human confirmed |
| Merging | Threads should be able to merge automatically | Covered by the merger rules on claude-workspace main. The unattended scheduled merger is a follow-up (change-tracking.md, section 10) |

Notes where our docs change because of these answers:

1. **Tenant terms.** The question is closed as the author sees it. What we have is the author's understanding. We have not seen a written policy from whoever provides the tenant (Assumption: that understanding is right, label stays until the terms are seen).
2. **The tenant limit, in practice.** Allowed: testing, demos, learning, checking facts. Not allowed: the knowledge base or any product being built on data that only exists in that tenant, or screenshots and records that make the product depend on it. Proposal, for him to confirm: facts are verified in the test tenant and recorded as "tested" with the date and what we tested, but the product's own content comes from public sources, and any screenshot we publish is taken in a trial or developer tenant of our own. Not yet known whether screenshots of a test in the test tenant would count as relying on it. A pushback from us: do not guess, ask the tenant provider or use our own trial for anything published.
3. **The owner's strengths shape the first slice (history: later facts and decision 0006 changed the slice).** He is strong in endpoint management (Intune, device compliance, Defender for Endpoint) and weak in Azure. A knowledge base needs a human who can say "that is wrong" about the layer 2 facts. Where he is strong, he can be that person. Where he is weak, the facts rest on Learn and tenant tests alone, so the trust labels have to be stricter there and he should not be asked to vouch. This changes my earlier slice recommendation, see section 4.
4. **Learn through an MCP connector.** The owner remembered a Microsoft Learn MCP connection. It is reported connected on his account and authless, with `microsoft_docs_search`, `microsoft_docs_fetch` and `microsoft_code_sample_search` tools. Not verified by me from this session. It is folded into the sourcing plan in `knowledge-base-and-tools.md`, section 3.1, as a spot check tool only. The owner then clarified that his goal is a full private copy of Learn knowledge as our own extended database. The bulk path for that is the openly licensed MicrosoftDocs repos (CC-BY-4.0, attribution required), not the connector and not the Learn website. How much of Learn those repos cover is Not yet known and is measured by spike S10 (section 3.2 of the same doc).

### D1. Who is the site for? (Answered, see 3.0)

- Recommendation: build first for working Microsoft admins and security engineers, people like the owner who know the basics and want exactness and speed. Exam candidates are a second audience served by Paths and the coverage map. Not a beginner course.
- Facts behind it (named): the content the owner asked for (Key Vault, OIDC, baselines, Defender sanity checks, tenant setups) is practitioner level, and the repo is private with no launch decision.
- Not yet known: whether the owner wants a public launch, and whether he wants it to serve beginners too.
- What this changes: difficulty labels, which exams get coverage, tone, what we build first.
- Default if no answer: we proceed on the recommendation and label it an Assumption in the docs.

### D2. Check the tenant provider's and Microsoft's terms (Answered in part, see 3.0. Microsoft trademark and screenshot terms are still open)

- Recommendation: the author asks the tenant provider (or reads the policy) two questions before the tenant is used and before anything is public: (1) may I run a personal project about Microsoft products and publish it, and (2) may I use a tenant provided by a third party for it. We provide the exact wording. Meanwhile we write only from public sources and do not use anything from internal systems.
- Facts behind it: this was written under an earlier assumption that has since been closed (section 3.0). Kept for the record (decision 0002).
- What this changes: whether the tenant plan holds, whether public launch is possible, what we may say about the owner's experience.
- Default if no answer: private only, no tenant use, no stories that come from work.

### D3. Who plays the rooms? (Parked, Play is backlogged)

- Recommendation: the owner plays one room now (about 30 minutes) and names two or three people, junior to intermediate admins he trusts, who will each play two rooms. We prepare the protocol and the log.
- Facts behind it: five rooms exist and no human has played any, and an expert alone cannot show what a beginner finds hard (room method section 5.2).
- Not yet known: whether such people exist for him, and whether consent and recording are fine.
- Default if no answer: AI playtest only, which measures clarity and not human time. Estimates stay labelled "estimate".

### D4. Will you give us 15 minutes per room idea? (Parked, Play is backlogged)

- Recommendation: yes, for the first three rooms, in plain text or voice notes. Using his experience is the one thing agents cannot replace.
- Facts behind it: Tier 4 in the source ranking, and the fault the reference rooms cover is not necessarily the fault real admins hit.
- Default if no answer: we use Tier 1 and Tier 2 sources only. Rooms will be correct and may feel generic.

Everything else is ours to decide and tell after. This includes the room method, the brief and ledger formats, the rubric, the formula, the playtest protocol, the validators, ordering, and the shared plugin. Say "undo" to any of them.

## 4. Proposed sequence

The aim: an evidence based knowledge base before any product volume. This is a proposal to spar on, not a promise of dates. Revision 2: Play and Tools are backlogged, the knowledge base leads.

| Slot | Work | Why now | Needs from the owner |
| --- | --- | --- | --- |
| 0 | Done: audience (admins and security engineers first) and tenant limits recorded from the owner's answers. Open: Microsoft trademark and screenshot terms | Everything downstream depends on these | Nothing new |
| 1 | Knowledge base spikes S1 to S10, including the Learn MCP connector as a spot check tool (S9) and a measurement of how much of Learn the public repos cover and how big a private mirror would be (S10). Output: what each source gives, how accurate, how big, how it can be refreshed | Turns guesses about sourcing into numbers. See `knowledge-base-and-tools.md` | Sparring on the options |
| 2 | Thin foundation: layer 1 and layer 2 record schemas, source pins, the check that every product fact points at a record, first coverage count (#35, #20) | Cheap, and it is the base everything else uses | The order and the slice (below) |
| 3 | First slice, end to end (superseded by decision 0006: device compliance plus Conditional Access first, endpoint management second). Original text: endpoint management first (Intune enrolment, compliance, Defender for Endpoint), because the owner can say what is wrong. Then an identity slice (Entra sign in, Conditional Access) because the first one depends on it and it is shared by everything | A slice proves ingestion, verification and review on real facts | The owner reviews layer 2 records in the endpoint slice |
| 4 | Staying current: feed registry and weekly digest (#21), repo diff watcher, retirement tracker if a source exists (#36) | A base that goes stale is worse than none | Names of feeds he reads |
| 5 | Schemas and validator for Guide and Checklist (#32), common core (#33), framework trial (#38), design system, first checklists and three pilot guides at Level 1 (#34), as the first products on the base | Products arrive only when there is a base to cite | Framework decision |
| 6 | Tenant tests of layer 2 facts and guides (the test tenant for verification), our own trial tenant for anything published (#29 reshaped) | Tested labels need a tenant | A look at the screenshot question |
| 7 | Backlog, in this order unless the owner says otherwise: tutor for a friend, Tools (error lookup first), Play (re-audit the five rooms under the room method, then new rooms) | Each is a product on the base. Their method docs already exist | The owner plays rooms himself when Play starts |

Note on the slices (history, superseded by decision 0006), a pushback on my own earlier recommendation: I first suggested Conditional Access plus Exchange mail authentication. Given that the owner is strong in endpoint management and weak in Azure, a first slice in his strong area gives us a human who can catch wrong layer 2 facts, which is the thing no agent can supply. Identity comes second because endpoint compliance and Conditional Access depend on each other. Exchange waits. If he would rather learn Azure through the project, that is a legitimate reason to pick an Azure slice, but then the trust labels for it should be stricter and the tenant tests matter more. His call.

### What changes on the board

Done: #11 to #14 (new rooms) were moved to backlog. Proposal, still not applied (listed for the coordinator): move the other Play and Tools issues (#10 engine v2, #15 room audit, #22 browser tools, #9 room smoke test) to backlog as well, keep #20, #21, #35, #36 and #32 as the front of the queue, and add issues for the knowledge base spikes, the record schemas, the Learn MCP check, the feed registry, the claim ledger and the metrics status note.

### Usage until about 10 Dec

Spend it on slots 1 to 4 of the revised sequence: the sourcing spikes, the thin foundation, the first slice (compliance and Conditional Access, decision 0006) and the staying current watchers. Those compound. Do not spend it on mass content or on Play and Tools before the first slice shows what our checks actually find, because every item written before then may need rework. Assumption: agent drafting errors are common enough to matter; the first slice will give the first real number (unsupported claims per audited record).

## 5. Known unknowns, in one list

- Who the audience is and whether there is a launch (D1).
- Tenant provider rules, tenant eligibility and licences, Microsoft trademark and screenshot terms (D2, content model section 11).
- Whether agent sessions can read Learn pages reliably and what terms apply (#36).
- Whether automated screenshot capture works on Microsoft portals (#37).
- Whether AI playtests predict human findings. We will compare on the first rooms.
- Whether the formula for room time is any good. Needs about ten human plays.
- How many exam objectives and Learn modules exist for the exams we choose.
- The scheduling features on the owner's plan (shared repo, area on self-continuing work).
- Whether anyone is willing to playtest (D3).
- Whether visitor analytics is wanted (deferred).
