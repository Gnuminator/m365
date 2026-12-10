# Staying current, following sources, and a personal tutor: options to discuss

Update 3 Dec 2026, evening: the in-depth, verified design for staying current is now `docs/design/change-tracking.md`. Where it disagrees with section 1 here (for example the feed list), that document wins, because it was checked against the real feeds and pages.

Status 3 Dec 2026 (later): the staying current part (section 1 and 2) is part of the knowledge base work and is scheduled. The tutor (section 3) is backlogged behind it, as are rooms and tools. The owner's friend is an exam candidate asking about a few questions, which fits the second audience.

Written 3 Dec 2026 after the owner agreed that the knowledge base is the real product and asked three things: how it stays up to date, how we find and follow blogs and community sources, and how a friend could get a tutor that uses the knowledge base to build tailored tutorials and escape rooms. Options with recommendations, to spar on. Nothing here builds anything. It extends `docs/design/knowledge-base-and-tools.md`.

Labels: **Verified** (read from the named page on 3 Dec 2026), **Assumption**, **Not yet known**. Not legal advice.

The owner's core principle, which this whole document serves: you only learn by doing. Reading and videos are input. The product is practice. That is why rooms matter, and why the tutor below ends every lesson with something the learner does.

## 1. Staying current

### 1.1 What "current" means

Microsoft changes in four different ways, and each needs a different watcher:

| Kind of change | Example | How often | Watcher |
| --- | --- | --- | --- |
| Source text changed | A docs page was rewritten, a cmdlet gained a parameter | Daily across all of Microsoft | Diff the pinned source |
| Announced change | A feature rolls out, a default changes | Weekly | Feeds and release notes |
| Dated retirement | An old sign in method ends on a given date | Monthly, but with hard deadlines | Deprecation tracker |
| Behaviour changed with no announcement | The portal moved a setting, an error message changed | Unpredictable | Tenant re-test, screenshot age, community leads |

The first three can be mostly automated. The fourth cannot. It is why layer 2 records and guides carry a re-test date.

### 1.2 The watchers

**Source diffs (layer 0 to layer 1).** For every repo we pin (see the knowledge base doc), a scheduled job fetches the newer commit, re-extracts layer 1 records, and diffs them against the old ones. Output: a list of records that changed, were added, or vanished. Each record is cited by items (the ledger links claim to record), so we know exactly which rooms, guides and tools use a changed fact. Those items become `stale` with a reason and a refresh issue. This is the best change feed we have, because it is exact, free of noise and does not depend on Microsoft announcing anything. Assumption: it works if the sessions can clone the repos (spike S1).

**Feeds.** Items seen so far, with how well we know each:

| Feed | What | Status |
| --- | --- | --- |
| Microsoft 365 Roadmap RSS: `https://www.microsoft.com/releasecommunications/api/v2/m365/rss` | Roadmap updates, many per day | URL read from a third party feed reader page. Not fetched from Microsoft. Format not seen. Not verified |
| Azure service updates: `https://www.microsoft.com/releasecommunications/api/v2/azure/rss` | Azure updates | Same, third party listing only. Not verified |
| Graph changelog: `https://developer.microsoft.com/graph/changelog` | Graph additions and deprecations, said in a 2020 blog post to have RSS and filters | Page not fetched. The newer developer changelog page loads its entries with scripts and showed no feed link. Not verified |
| GitHub release and commit feeds for the repos we pin | Changes in tools like Azure CLI and the Graph PowerShell SDK | Assumption: GitHub offers Atom feeds for releases and commits. Not tested here |
| Microsoft Tech Community blogs | Product team announcements | Assumption: boards offer RSS. Not tested |
| Message center and Service health | Tenant specific announcements | Need a tenant. Not tested. the test tenant may be used to read them for information gathering, but nothing may depend on it (fundamentals map, section 3.0) |

Rule: a feed URL enters the registry only after we fetch it, see the XML, and record the format and a sample item. The registry file (proposed `content/sources/feeds.yaml`) holds: id, URL, kind, owner, trust tier, why we follow it, services, check interval, last checked, last item seen, and the licence or terms note.

**Deprecation tracker.** The parked `Change` type in the content model becomes real once S8 shows a reliable source. Each record: what is retiring, the date, what replaces it, who is affected, the source link and which of our items mention it. A weekly check lists anything retiring within 90 days that our content still teaches as current. Not yet known: whether Microsoft publishes retirements in one machine readable place. Candidates are the roadmap feed, the Graph changelog, and Learn pages about retirement. Needs the spike.

**Item level freshness.** Already in the content model: review dates, source hashes, screenshot age. These catch what the others miss.

### 1.3 The triage loop

1. Watchers write candidates into a weekly digest issue, not into content.
2. A curator agent (new role, shared repo) sorts candidates: affects an existing item, suggests a new item, noise.
3. Items affected are marked stale and given a refresh issue with the changed record attached.
4. New item ideas go to the backlog as `status:backlog`. A planner promotes them.
5. Anything with a deadline in the next 90 days is flagged to the owner in the weekly status note.

### 1.4 Cost and limits

Each scheduled run uses usage. Proposal: one weekly run for diffs and feeds, read only, opens issues and a digest, never changes content. Daily only for the retirement tracker if it proves worth it. Scheduled runs depend on what the plan allows (Not yet known, see the shared repo document). Spend control: the diff step is a script, not an agent. An agent is only used to triage what the script found.

## 2. Finding and following blogs and community sources

### 2.1 Prefer feeds, then APIs, then a browser last

| Method | Good | Cost and catch |
| --- | --- | --- |
| RSS or Atom feed | Cheap, stable, polite, meant for this. Gives titles, dates, links, often a summary | Not every site has one. Feeds carry only a part of the text, which is fine because we only need the pointer |
| Official API | Structured, supported | Keys, limits and terms. Reddit's API terms are one to read carefully (Not verified) |
| Reading a page in a browser (the built in browser pane or Chrome) | Works for sites with no feed. Sees what a person sees | Slow and uses much more usage (screenshots, scripts). Breaks when layouts change. Terms and robots rules apply, and we saw one site block automated reads of some pages. Ask first per site |
| Scraping with scripts | Fast | Same terms problem and brittle. Not recommended |

Recommendation: feeds first. Browser reading only for a named page that has no feed and matters, and only after the owner says yes to that site. No bulk scraping, ever.

Pushback, since the owner asked for it: "scrape the blogs we need" is the wrong first move. Most of what a blog gives us is a pointer plus an opinion. We need the pointer, which a feed gives for free, and then a human or an audited agent decides whether the claim holds. Bulk copying blog text adds licence trouble and unverified claims to the base, which is the opposite of what we want.

### 2.2 How a source gets onto the list

A source is added by a person (the owner or a planner), never by an agent alone. Criteria, scored in the registry:

1. Authority: written by the product team or a known practitioner with a track record.
2. Accuracy history: do their posts hold up when checked? We learn this from audits and record it.
3. Update rate: how many useful items a month.
4. Feed or API available.
5. Reuse terms: we link and summarise in our own words. The registry records any stated licence.
6. Overlap: skip a source that only repeats a first party one.

Start small: first party only (the feeds above plus the Tech Community boards for services we cover). Add community blogs one at a time, the owner suggesting names. The cap is a number we choose from the digest volume, for example 30 feeds. Review the list every quarter and drop sources that produced nothing useful.

### 2.3 Community sources (Reddit, forums, social)

As agreed earlier: manual curation, leads only. Candidates that are useful for finding which real problems admins hit (the scenario source for rooms). Nothing from them enters layer 1. A Note carries a caveat and a claim status. Reddit feeds and API are possible, but there is no need yet and the terms are Not yet known.

### 2.4 What the owner is best placed to give

A starter list of ten to twenty blogs and communities he actually reads. That is better than anything we would find by search, and it also shows what he values.

## 3. A personal tutor for a friend

### 3.1 What it should do

For a named learner at a given level and with given goals, it would:

1. Ask a few questions (role, what they know, what they want to be able to do, time they have).
2. Build a short plan from the knowledge base and our items.
3. Teach by doing: explain briefly, then give something to do. A room puzzle, a guided lab task, a "break it and fix it" exercise, or a small quiz is a poor substitute and used only to check recall.
4. Generate tailored practice: an interactive tutorial or an escape room fitted to the learner's level and goals, grounded in knowledge base records.
5. Remember progress in a learner file, adjust level, and recap.

### 3.2 Options for how to deliver it

| Option | What the friend needs | Good | Cost and catch |
| --- | --- | --- | --- |
| A. A tutor skill and plugin in the shared repo, used in Claude Code or Cowork | A Claude account with access to those features, and a copy of the knowledge base files | Fits what we already have (the plugin marketplace exists). Knowledge base is files in a repo, so the skill reads them directly. No server | The friend needs a Claude plan and the repo (private today). Setup is technical. Not yet known: how a friend installs a plugin from a private repo |
| B. A Claude project shared with the friend, with the knowledge base as project files | A Claude account and project access | Easy for the friend. Instructions and files in one place | Project sharing rules are Not yet known. This project is private to the owner (nobody else can be added). Files would be a copy, which goes stale |
| C. A page on our site with tutor features that need no AI at run time | Just a browser | Easy, free, safe: the tutor content is generated ahead, audited, and static (paths, rooms, quizzes by level) | Not personal. No free form questions. Sits on the framework work |
| D. A hosted agent behind our site calling the API | Just a browser | Most polished. Anyone can use it | Costs money per use (memory: avoid API spend unless necessary), needs accounts and hosting, abuse and safety work, and any wrong answer is published under our name. Ask first. Not recommended now |

Recommendation: A first, with C as the stable base. A gives a real personal tutor quickly and uses the base as it is, and the owner can try it himself first. C is how audited rooms and paths reach people who are not set up for A. D waits.

Not yet known, needs checking before choosing (a task for the coordinator): whether a friend with their own Claude account can read a private repo or a shared project, and what the owner's plan allows.

### 3.3 The tutor's rules (where I push back)

1. **Grounded only.** The tutor teaches from knowledge base records and our items. When it needs a fact that is not there, it says so, adds a research request, and does not answer from memory. This is the same rule as for authors, because a tutor that sounds sure about a wrong admin step is worse than no tutor.
2. **Generated rooms are second class.** A room the tutor builds on the fly for one learner is labelled "generated for you, not audited". It must pass the static checks and carry a claim ledger tied to knowledge base records. It never goes onto the site without the full audit in the room method. This is a real tradeoff. Fully generated practice is the best way to tailor, and also the easiest way to produce plausible nonsense. We accept it for personal study because the learner sees the label and the sources, and we refuse it for publishing.
3. **Safe practice.** The tutor never asks a learner to change a real tenant without a lab or trial tenant, a stated undo, and the learner's confirmation. Hands on practice for a friend should happen in a free trial or developer tenant, or in the simulated rooms. Not yet known what free tenants are available to a friend today (the content model records the same unknown for us).
4. **No secrets.** The tutor never asks for passwords, tokens or tenant ids, and tells the learner not to paste them.
5. **Privacy.** The learner file stays with the learner. No names, no data collected by us.
6. **Honest about limits.** It states the confidence of what it teaches (checked, tested, community) using our trust labels.

### 3.4 What exists and what is missing for the tutor

| Piece | Exists | Missing |
| --- | --- | --- |
| Knowledge base | Not yet | The thin foundation and first slices |
| Rooms and the engine | Five rooms, four puzzle types | A room generator template that takes a brief and records and outputs a valid room file plus ledger. The room brief template is already proposed |
| Skills and plugin | Plugin marketplace with workspace skills | A tutor skill, a learner profile format, a lesson template, a "generate a room from a brief" skill |
| Level model | Difficulty rubric (draft) | A learner level model: how we judge where someone is (a short diagnostic) |
| Evaluation | None | A way to know the tutor works: a pilot with the owner then one friend, a short log of what helped |

### 3.5 Questions for the owner

1. Who is the friend, at what level, and for what goal? (An actual person is the best test of whether this idea is good.)
2. Does the friend have, or would they get, a Claude account?
3. Is he comfortable that generated practice is labelled unaudited?
4. Are free tenants available to the friend for hands on work? Unknown to us.

## 4. Standing rule: push back

The owner asked us to push back when an idea is weak or a decision looks wrong, and said an agent that just does as told is not useful to him. This is now a standing rule in the shared operating model (section 3) and in this project's CLAUDE.md, and saved in project memory. In short: say the objection plainly, give the reason with named facts, give a better option, then follow his decision if he still wants it (unless it breaks a safety or ask-first rule). Not being agreeable is the job.

## 5. Where this fits in the sequence

Adds to the fundamentals map:

| Slot | Addition |
| --- | --- |
| 2.5 | Spike S8 widened: test the feed URLs above, the repo diffs, and one deprecation source |
| 4 | Feed registry and weekly digest (builds on issue #21). Retirement tracker if S8 finds a source |
| 5 | Curator agent and skill in the shared repo |
| 6 | Tutor skill and learner profile, pilot with the owner, then the friend (needs the first knowledge base slice) |

The tutor is deliberately late. It is only as good as the base underneath, and building it first would make it answer from memory.

## 6. Known unknowns

- Whether any feed listed above is real, current and stable (all unverified).
- Whether sessions can clone the repos the diff watcher depends on (S1).
- Scheduled run limits and cost.
- Reddit and other site terms.
- How a friend gets access to a plugin, a repo or a shared project.
- What free or trial tenants exist for a friend.
- Whether generated practice teaches well. The pilot will tell us.
