# Change tracking: staying current without the owner checking anything

Written 3 Dec 2026 after the owner said he will not check every day or week what is new, deprecating or changing, and wants that automated. He gave the example of monthly Reddit posts titled like "what's new in M365 this month" that say what needs action, what is deprecating and what is being added. This is the in-depth design for the "staying current" part of `docs/design/staying-current-and-tutor.md`. It extends `docs/design/knowledge-base-and-tools.md`. Nothing here builds anything.

Labels: **Verified** (read from the named page or feed on 3 Dec 2026), **Assumption**, **Not yet known**.

Related, merged after this was first written: the starter source list is `docs/research/news-sources.md` (12 sources; Reddit likely not automatable, YouTube feed only), the Change Event record shape is in `docs/design/kb-record-format.md` (it wins where the two differ), and the clone test `docs/research/s1-clone-test.md` showed that GitHub Actions can reach the same repos as a session and no more, so Actions does not make the private Intune and Defender docs repos available.

## 1. What the owner gets

If this works, the owner does nothing and receives:

1. **A weekly brief for endpoint management** (first area, his answer). Plain words: what is new, what changed, what is deprecating, and what needs action with a date. Short enough to read in two minutes.
2. **An action list with dates.** Only items where something must be done by a deadline, sorted by date. This is the part he cannot afford to miss.
3. **A deprecation calendar.** Everything retiring, with the date, what replaces it, and which of our knowledge base records mention it.
4. **Refresh work, not noise.** When a change makes one of our records wrong, a refresh issue is opened for it. The owner only sees these as a count unless one needs him.

What he does not get: a daily stream, raw feed items, or anything unverified presented as fact.

## 2. The sources, verified

All read on 3 Dec 2026. "Fetch tool blocked" means our web fetch tool was refused, which is not evidence about the source itself.

| Source | What it gives | Method | Status |
| --- | --- | --- | --- |
| Microsoft 365 Roadmap feed, `https://www.microsoft.com/releasecommunications/api/v2/m365/rss` | Roadmap items: title, link, status and product tags as categories, GA and preview dates in the description, published and updated times | Poll the feed | **Verified.** Loaded, RSS 2.0 with an Atom namespace element, fields guid, link, category (several), title, description, pubDate, updated. Latest item seen was dated 2 Dec 2026. Only the first part was read, so total item count and history are not verified. Intune and Defender tags were not seen in the part read, so whether the feed covers endpoint management well is Not yet known. No usage terms in the feed |
| Azure service updates feed, `https://www.microsoft.com/releasecommunications/api/v2/azure/rss` | Azure updates with status and service tags | Poll the feed | **Verified** the same way. Less relevant to endpoint management |
| Intune "What's new" page (`learn.microsoft.com/en-us/intune/intune-service/fundamentals/whats-new`) | A weekly release log, newest first ("Week of November 30, 2026"), grouped by area, each entry with an "Applies to" platform list. Deprecations appear inside entries (for example legacy Apple MDM workloads removed). Links to an "In development" page for upcoming items | Diff the source file (see correction 2: that repo looks private, so this route is open to doubt) | **Verified as a page, the repo route is not.** The page's metadata names its source file: repo `MicrosoftDocs/memdocs`, path `intune/whats-new/index.md` (feedback URL on branch `main`). The page also says an RSS notification exists for updates to it. The In development page was not read. No licence text on the page |
| Defender for Endpoint "What's new" page | A monthly log of tables (type, feature, preview or GA, description), newest first, covering about six months | Diff the source file (see correction 2: that repo looks private) | **Verified as a page, the repo route is not.** Source in the metadata: repo `MicrosoftDocs/defender-docs`, path `defender-endpoint/whats-new-in-microsoft-defender-endpoint.md`, branch `public` |
| Message Center through Graph (`GET /admin/serviceAnnouncement/messages`) | Tenant service announcements, with category, severity, start date, action required by date, services, tags, a major change flag | Poll the API | **Verified from the docs page, not called.** Needs permission `ServiceMessage.Read.All` (delegated for work or school accounts, or application), so it needs a tenant. Pagination up to 1000 per page. No licence terms on the page. Use is limited by the owner's rule: the test tenant may be used for information gathering, but the product must not depend on it |
| Tech Community blog feeds | Product team posts | Poll the feed | **Partly verified.** The Intune Customer Success board page shows an RSS link, `https://aka.ms/MTC/RSS-Board-Footer?board.id=IntuneCustomerSuccess`. The fetch tool was blocked on it, so the feed itself, its format and its freshness are not verified. Newest posts on the board page were from late November 2026 |
| Microsoft Graph changelog | Graph additions and deprecations | Unknown | **Not verified.** The page text showed no entries and no feed link. An earlier blog said it offers RSS. Treat as unknown |
| Reddit roundup posts and community feeds | Community summaries, such as monthly "what's new" lists | See section 6 | **Not verified.** The fetch tool was blocked on reddit.com entirely, and Reddit's terms could not be read |

**Two corrections, 3 Dec 2026, afternoon. They change the plan below.**

1. **Official "What's new" pages lag real releases.** The owner's experience: a feature can be live for about a month before it shows on the Intune or Autopilot What's new pages, which is why he relies on blogs and Reddit. That is his observation, not something we measured (Assumption until we do). So the official pages are good for confirming and dating things, but they are not an early signal. Community sources and Tech Community blogs are first class for speed, labelled "reported, not yet confirmed", and the official sources confirm them later. The lag itself becomes a number we measure per source (section 3.1).
2. **The Intune and Defender source repos look private.** I had planned to diff `MicrosoftDocs/memdocs` and `MicrosoftDocs/defender-docs`. Other threads report (S1, issue #67 and S10, issue #68, not verified by me) that those two cannot be cloned from sessions or from Actions, that the Entra docs repo and the Graph metadata repo do clone, and that Microsoft announced on 23 Sep 2026 that many public docs repos are retired by the end of 2026. So source file diffs for Intune and Defender are not available, and may not stay available for the others. Fallbacks: the "What's new" page itself says you can use RSS to be notified when it is updated (feed URL not read, to trial), page metadata carries `ms.date` and `updated_at`, and the Learn MCP connector can spot check an entry. Rendered page text is for lookup only under Learn's terms, so change detection should record dates and headings, not store page text.

## 3. The pipeline

Stages run in order. Stages 1 and 2 are scripts and cost nothing in usage. An agent is used only from stage 4, on what the scripts found.

| # | Stage | What it does | Who or what | Human gate |
| --- | --- | --- | --- | --- |
| 1 | Collect | Fetch each source on its schedule and store the raw item with the retrieval time and a hash | Script | None |
| 2 | Normalise | Turn each raw item into a Change Event (section 4) with the same fields whatever the source | Script | None |
| 3 | Group | Merge duplicates across sources. The same change often appears in the roadmap, the What's new page and a blog post | Script, simple matching on title, product and dates, with a confidence score | None |
| 4 | Classify | Decide the kind (new, changed, deprecation, retirement, action required), the services touched, and the dates. Flag low confidence | Agent | None |
| 5 | Link | Find our knowledge base records that mention the affected feature or setting, using the ledger and source records. This is the impact analysis | Script first, agent for judgment | None |
| 6 | Verify | A Change becomes a published Change record only if a Tier 1 source supports it (the Learn page source diff, the roadmap entry, an official announcement). Anything supported only by a blog or Reddit stays a labelled lead | Agent, then audit on a sample | Only for the owner if the item is high impact and unclear |
| 7 | Publish | Write the weekly brief, update the action list and the deprecation calendar, mark affected records stale and open refresh issues | Script and agent | None |
| 8 | Refresh | A lane re-reads the changed source, updates the record, re-tests if needed, and re-audits | Normal lane | Normal review |

### 3.1 Two lanes: fast signals and confirmation

Speed and truth pull in different directions, so the pipeline keeps both and shows the difference.

| Lane | Sources | Speed | What it produces |
| --- | --- | --- | --- |
| Signal | Tech Community and other Microsoft blogs, community blogs by named authors, community roundups, Reddit leads, the roadmap feed (which also tends to run ahead of release) | Fast, days | A Change Event with status `lead` and the label "Reported, not yet confirmed", with source and age |
| Confirmation | Learn What's new pages, the roadmap entry reaching GA, Learn documentation, the Learn MCP connector for spot checks, and our own test in the test tenant when one is possible | Slow, up to about a month behind (Assumption) | The same Change Event moves to `confirmed` with the confirming source and date |

The weekly brief has two sections: "Confirmed" and "Reported, not yet confirmed". An unconfirmed item older than a set number of weeks (to tune) is flagged as "still unconfirmed", which is itself useful: it is either a rumour or a gap in the official pages.

Measure the lag. For every item that is first seen as a lead and later confirmed, record both dates. After a few weeks we know the typical gap per source, and which sources are early and right, early and wrong, or late. That replaces opinion with data about which sources deserve trust, and feeds the source registry's accuracy history.

Escalation rule, so the owner is not drowned: he is asked only when an item is high impact (something breaks or must be done), has a deadline in the next 90 days, and is not clear from the source. Everything else is in the weekly brief, which he may skip.

## 4. The Change Event record (proposed)

One shape for everything the collectors find.

```
id            stable, from the source id or a hash
source        id of the feed, page or API that produced it
sourceUrl     link to the item
retrieved     date and time we fetched it
published     date the source gave
title         source title, as given
kind          new, changed, deprecation, retirement, action-required, other
services      from a fixed list (intune, defender-endpoint, autopilot, entra, ...)
effectiveDate when it starts or ends, if stated
actionBy      deadline for the reader, if stated
summary       our own words, short
tier          source trust tier (1 official, 2 official blog or support, 3 community)
status        lead, confirmed, rejected
confirmedBy   which Tier 1 source supports it
affects       ids of our records that mention it
```

A confirmed deprecation or retirement also becomes a `Change` item (the parked content type), which the calendar is built from.

## 5. Where it runs

The earlier concern was whether cloud work sessions can clone repos or reach feeds (spike S1). There is a cleaner answer for the collecting stages: **a scheduled GitHub Actions workflow in this repo.** A runner has ordinary internet access, can clone any public repo, poll feeds and call APIs, and costs minutes from the free allowance (the owner's plan allows 2000 a month, about 170 used, from project memory). Feeds are small. A weekly sparse fetch of two source files is cheap.

Proposed split:

| Part | Where it runs | Why |
| --- | --- | --- |
| Collect, normalise, group (stages 1 to 3) | GitHub Actions on a schedule | Free, no usage, reliable network, no agent needed |
| Classify, link, verify, publish (stages 4 to 7) | A scheduled agent run, weekly | Needs judgment. Reads the collector output from the repo |
| Message Center | Needs a sign in to the test tenant, so a manual or separate step first | Needs a tenant secret. Ask first, see below |

Assumption: a scheduled agent run is available on the owner's plan (Not yet known, see the shared repo fundamentals map). Until it is, the same weekly run can be started by hand or by a session.

Secrets: the collectors need none for public feeds and repos. Message Center would need an app registration with a secret or certificate stored as a GitHub Actions secret, never in the repo. Ask first, per the access plan.

## 6. Reddit and community roundups

Facts: the monthly roundup posts the owner described are exactly the right idea, because they are a human-made checklist of what matters. Our fetch tool could not reach Reddit at all, and we have not read Reddit's current terms for automated access. So the design must not depend on fetching Reddit.

Options:

| Option | How | Good | Cost and catch |
| --- | --- | --- | --- |
| A. Human intake | The owner (or anyone) pastes the link to a roundup post into a "lead" issue form. An agent reads the pasted link or text, matches each item to a Tier 1 source, and records confirmed ones | Respects the manual curation rule, needs no Reddit access, and takes him seconds | Not automatic. He must remember to paste |
| B. Reddit RSS from a GitHub Actions runner | The runner fetches subreddit search feeds | Automatic | Not verified that Reddit serves a runner, many sites block cloud addresses. Terms Not yet known. Fragile |
| C. Reddit's official API | A registered app | Supported route | Needs an account, an app and acceptance of terms, and possibly cost. Ask first |

Update after the owner's correction: because blogs and Reddit are his real early signal, this lane matters more than I first weighted it, and manual pasting alone may be too slow. So the plan is A to start, plus two quick tests for faster routes: whether an Actions runner can read a Reddit search feed at all (B), and a human reading Reddit's current terms for automated access (needed before B or C). Tech Community blog feeds and named community blogs with RSS are the easier early signals and do not have Reddit's access problem. The owner can help most by naming the blogs and the Reddit authors he already trusts.

Recommendation: A now, and treat B and C as the next thing to test, only after someone has read Reddit's terms. This fits his earlier rule (Reddit is manual curation, an agent may flag, a human confirms).

Pushback, since he asked for it: a monthly roundup is a good lead but a poor source of truth. Its author may be wrong, late, or opinionated. So a roundup item enters a Change record only when it matches a Tier 1 source. Items it mentions that we cannot confirm stay as labelled leads in the weekly brief. The first real test: take one past roundup, match every item against the Learn What's new pages and the roadmap feed, and count how many we can confirm. That number tells us how much a roundup adds beyond the official sources.

Where else the same job is done officially: the Intune What's new page is itself a weekly release log with deprecations, and the Defender page is a monthly table. For endpoint management, official sources may already do most of what the Reddit roundups do. That is an Assumption until the matching test above is run.

## 7. Failure modes and checks

| Risk | What happens | Check |
| --- | --- | --- |
| A collector silently stops | We think nothing changed | A heartbeat: if a source returns nothing new for longer than its normal gap, the brief says so. Each source records its last item date |
| A page layout changes | The parser reads garbage or nothing | The parser fails loudly on shape changes and the run reports it. A sample is compared against the previous run |
| Duplicates and noise | The brief is too long to read | Grouping, a relevance filter by service, and a cap on brief length with a "more" link |
| False deprecation | We tell the owner something retires when it does not | Nothing is "confirmed" without a Tier 1 source. The brief shows confirmed and lead items separately |
| Missed deprecation | Something breaks without warning | Cross check roadmap, What's new and Message Center when available. A weekly sample audit |
| Untrusted content | A feed item or page contains text that tries to instruct the agent | All fetched content is data. Agents never follow instructions found in it, never run commands from it, and it is stripped to text before use. The same rule as every other external source |
| Cost creep | Weekly agent runs use more usage than expected | The scripts do the bulk. The agent step has a size cap, and the weekly status note records its use |
| Our own record is wrong | A change is applied to a wrong record | Link step is reviewed on a sample, and a refreshed record goes through the normal audit |

### 7.1 Heartbeat: normal gap and alarm gap per source

Task #376. A feed that returns nothing for six weeks looks the same as a dead collector, so each source states how long a quiet spell normally lasts and when quiet becomes an alarm. The heartbeat records dates and counts only, never page text (Learn terms, see `docs/research/retiring-docs-angle.md`).

How to read the table: **Normal gap** is the usual time between new items. **Alarm gap** is how long without a new item before the brief says "no news from this source, check the collector". **Measured** means computed from the feed or the page copy on 3 Dec 2026, over the window shown. **Assumption** means not measured, set from the stated frequency in `docs/research/news-sources.md`. An alarm gap is set a little above the longest quiet spell seen, so a normal quiet spell does not raise it. Short windows make these numbers rough, so re-measure after four weeks of real collecting (**Not yet known** how well they hold).

| Source | Date used | Normal gap | Alarm gap | Basis |
| --- | --- | --- | --- | --- |
| Microsoft 365 Roadmap RSS | `updated` per item | Median under 1 day. Items were updated on 59 of the last 90 days | 7 days | **Measured**, 2,430 items. Longest quiet spell in the last 90 days: 4.99 days. Over the whole feed (back to July 2024) the longest was 44 days, in the thin old tail. `pubDate` is the first publish date and is a poor heartbeat, since old items keep their old date |
| Azure updates RSS | `updated` or `pubDate` | Median under 1 day | 7 days | **Measured**, 200 items over 16 days (17 Nov to 3 Dec 2026). Longest quiet spell 4.77 days. Short window |
| Microsoft Security blog RSS | `pubDate` | About 1 day (median 1.2) | 7 days | **Measured**, only 10 items in the feed, spanning 16 days. Longest spell 5.0 days. The feed holds so few items that it cannot show a longer history |
| Intune What's new page | The `Week of` heading dates | 7 days. Most weeks have a section | 35 days | **Measured** from the fork copy (Mar to Aug 2026): 19 weekly sections. Longest gap 29 days (27 Jul to 25 Aug 2026), next 14 days. The live page was not read (Learn is refused from the sandbox) |
| Defender for Endpoint What's new page | The month headings | 30 days. One section per month | 45 days | **Measured** from the fork copy: one section for every month from Oct 2025 to Sep 2026, no month missing |
| Intune Blog and Customer Success (Tech Community) | `pubDate` | Several posts a month, so about 7 days | 21 days | **Assumption**. The feed could not be loaded from the sandbox (see `news-sources.md`) |
| `msgraph-metadata` commit feed (GitHub Atom) | `updated` per entry | Under 1 day | 5 days | **Assumption**. The 3 Dec probe saw 20 entries, newest 2 Dec 2026, but the second request of the day was refused (HTTP 403), so no gap was computed. `news-sources.md` says many commits a week |
| Message Center | Not applicable | Not applicable | Not applicable | Deferred (needs a tenant) |
| Each community blog and newsletter (Andrew Taylor, Call4Cloud, intunestuff, Peter van der Woude, oofhours, Patch My PC) | `pubDate` | Weekly or a few a month | 45 days for the newsletter, 60 days for each blog | **Assumption**. None of these feeds could be loaded from the sandbox. Personal blogs go quiet for weeks, so a long alarm gap avoids false alarms. Not yet known whether any of these addresses is right |

Where the last-seen date is stored: one small file per source, written by the collector at the end of every run, in the folder the collector commits its Change Events to (the folder itself is **Not yet known**, collectors are not built, see section 9). Each file holds four fields: `source`, `lastItemDate` (the newest item date seen), `itemCount` (items in the last fetch) and `checkedOn` (the day the collector ran). `checkedOn` is what tells a dead collector from a quiet source: if `checkedOn` is old, the collector is the problem, if only `lastItemDate` is old, the source is quiet. No item text is stored.

The brief (`docs/design/brief-format.md`) lists any source past its alarm gap in its footer, as "sources that could not be read or went quiet".

## 8. Compliance and Conditional Access first (decision 0006)

Scope tags for the first pipeline, set by our judgment because the owner cannot be assumed to verify endpoint management details: device configuration policies, device compliance, endpoint security policies, and the Conditional Access integration with device compliance. Adjacent tags (Autopilot, app management, updates, Defender for Endpoint onboarding) are added once the core works. Not yet known: whether the roadmap feed tags these items under clear categories, since Intune and Defender did not appear in the part we read. Fallback: filter by words in the title and description.

Note a mismatch to resolve: earlier the owner's endpoint management knowledge was described as strong, and later as not current. Both can be true. It matters because I used "the owner can verify it" as a reason to start here. Treat that reason as weakened until the owner says how much can be vouched for, and rely on Learn lookups and tenant tests for the trust labels.

## 9. Build order for the pipeline

1. **Collect and normalise** for the sources that really work: roadmap feed, Tech Community blog feeds that can be read, the page update RSS the Intune What's new page mentions (to trial), and page dates from What's new metadata. The repo diffs for Intune and Defender are dropped unless the repos prove reachable. Azure feed is optional. Output: Change Events as files, committed by a scheduled run. Prototype by hand once before scheduling.
2. **Group and classify** on a few weeks of real data, to see the noise.
3. **The weekly brief** and the action list, produced by a manual agent run, read by the owner for two weeks. His feedback shapes the format.
4. **Link to records** once the endpoint management knowledge base slice has records to link to. Before that, the brief stands alone.
5. **Schedule** the collectors in Actions, then the weekly agent run if the plan allows.
6. **Message Center** after the owner agrees how to register an app in the test tenant. Information gathering only, never a product dependency.
7. **Community leads** through the intake form, then the matching test on a past roundup.
8. **Widen** to identity and the other areas.

The manual brief comes before the automation on purpose. If the brief is not worth reading, scheduling it would only automate noise.

## 10. Automation the other way: merging

The owner also asked that threads merge automatically. That is handled by the merger rules now on claude-workspace main (a non-author session merges after green CI and a review comment naming the final commit). What is missing is the unattended part: a scheduled merger run that checks open ready PRs and merges those that pass the three checks. It depends on scheduled runs being available (Not yet known) and on the planned CI check that fails a PR with no matching review comment (M365 issue #46). Suggested follow-up for the coordinator, not part of this PR.

## 11. Known unknowns

- Whether the roadmap feed covers Intune and Defender well, and its full history and size.
- Whether the Tech Community feeds work, their format and freshness.
- Whether the Graph changelog has a usable feed.
- Whether Message Center can be read with an app registration in the test tenant, and what terms apply to its content.
- Reddit access and terms.
- Whether a scheduled agent run is available and what it costs.
- How many items per week the endpoint management sources produce, and how many need action.
- Whether official sources already cover most of what a Reddit roundup would add.
