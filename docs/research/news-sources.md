# Research: sources for the fast lane (Microsoft change news)

Researched 3 Dec 2026, updated the same day with more sources. Page content was treated as data only.

Purpose: pick the sources the "staying current" fast lane should read automatically. Fast lane items are labelled "reported, not yet confirmed" until an official page confirms them (slow lane). See `docs/design/` for the staying-current design.

## How much to trust this document

Read this first, because it limits what the ranking can claim.

- **Verified by fetching the feed** (from the research sandbox, 3 Dec 2026): the Microsoft 365 roadmap feeds (RSS and JSON) and the Microsoft Security blog RSS. Counts and dates below for those are measured.
- **Not fetched.** The sandbox only reaches a short list of hosts. Tech Community, Substack, WordPress and other blogs, Reddit, YouTube, Learn and GitHub feed URLs outside this project were all blocked (every attempt returned a connection failure). For those, the source exists (confirmed by search results), but the feed URL is **Assumption** (a standard pattern for that platform). Someone must curl each URL from an unrestricted machine (the home server) before the fast lane relies on it. This is a small task, listed at the end.
- **Author and blog details from memory** (oofhours, Call4Cloud and similar) are **Assumption**. Search results in this session confirmed the existence of Andrew Taylor's newsletter, the Tech Community Intune boards, intunestuff.com, petervanderwoude.nl, the Patch My PC blog and the Rubix blog.
- "How early" is a judgement, not a measurement. Not yet known: actual lead time over Learn "What's new". Measuring it is the best next experiment (see end).

## Which blogs did the owner mean?

- **intunestuff.com**. Confirmed by search: a blog at `intunestuff.com/blogs/`, one author page, an "about me" page that says Microsoft MVP, with categories (Intune, Identity, Security, Apple, Device management, Application management) and tags (Entra ID, LAPS, certificates, device enrollment, PowerShell). The author is "Joery" per the author page slug (Assumption, from a URL). Covers Intune and Entra how-tos and explainers.
- **Andrew Taylor**: his **Intune Newsletter** (weekly or near weekly roundup, on Substack at `andrewstaylor.substack.com`, earlier on SendFox). His own blog is `andrewstaylor.com` (Assumption, not opened). The newsletter is the high value part for us: a curated list of what changed that week.
- The official **Microsoft Intune Blog** and **Intune Customer Success** boards on Tech Community stay in the set as the official fast lane anchors.

## Ranked starter set (12)

Ranking is by value for endpoint management first, then identity, balanced against reliability and ease of automatic reading. The owner's named sources were all considered and are marked.

| # | Source | Covers | How early vs official docs | Reliability | Frequency | Feed or API | Status of feed |
|---|---|---|---|---|---|---|---|
| 1 | Microsoft 365 roadmap | Planned and rolling out features across M365, with product tags. Measured: 2,441 items, 23 tagged Intune, 15 Entra, 14 Defender for Office 365 | Earliest official signal. Appears before release, often months | High that the item exists, medium on dates (dates slip) | Updated daily (latest item modified 2 Dec 2026) | RSS `https://www.microsoft.com/releasecommunications/api/v2/m365/rss` and JSON (OData) `https://www.microsoft.com/releasecommunications/api/v1/m365`. No login | **Verified.** RSS about 3 MB, JSON about 3.5 MB. Poll daily with conditional requests. JSON has tags, status, dates |
| 2 | Microsoft Intune Blog (Tech Community) | Product team posts, monthly "What's new in Microsoft Intune", service releases | Early. The monthly post lands around the service release, usually ahead of Learn | High (official) | Several posts a month | Tech Community board RSS. Pattern `https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/board?board.id=MicrosoftIntuneBlog` | Assumption, blocked. Board id seen in search result URLs |
| 3 | Intune Customer Success blog (Tech Community) | Guidance, troubleshooting, deployment advice from support and CSS teams | Medium. Often explains a change after it ships | High (official) | A few a month | Same pattern, `board.id=IntuneCustomerSuccess` | Assumption, blocked. Board id seen in search results |
| 4 | Andrew Taylor, Intune Newsletter | Weekly digest of Intune and endpoint news, community posts, scripts, features | Early and wide. Collects fast lane items from many places, so it also helps find new blogs | Medium to high (curated links, his commentary is opinion) | Weekly or near weekly | Substack, `https://andrewstaylor.substack.com/feed` | Assumption, blocked. Issues dated through 2025 at least. Not yet known: whether it is still weekly in late 2026 |
| 5 | Message center archive by Merill Fernando (`mc.merill.net`) | Community archive of M365 Message Center posts, with RSS and an `llms.txt` | Early and official in origin (Message Center is where Microsoft announces tenant changes), without a tenant login | High for content, since it mirrors Microsoft. A personal project by a community member, so uptime is not promised | Daily | `https://mc.merill.net/rss.xml` exists per search results | Not fetched (blocked). Existence confirmed by search |
| 6 | `microsoftgraph/msgraph-metadata` commit feed (GitHub) | Every change to Graph API descriptions, including beta Intune and Entra endpoints | Very early for API and PowerShell changes, often before any blog or doc. Very noisy | High (it is the source) but raw. Needs a filter so only meaningful diffs surface | Many commits a week | Atom `https://github.com/microsoftgraph/msgraph-metadata/commits/master.atom` | Assumption (standard GitHub pattern, repo name from memory). Blocked here |
| 7 | Call4Cloud (Rudy Ooms, MVP) | Intune, Autopilot, Windows Update, security baselines. Known for finding changes and bugs before documentation | Very early for undocumented behaviour. Findings are sometimes later contradicted or fixed | Medium to high (deep technical, but community findings need confirming) | A few a month | WordPress, pattern `https://call4cloud.nl/feed/` | Assumption, blocked |
| 8 | intunestuff.com | Intune and Entra how-tos and explainers, by an MVP | Medium. More explainer than news, but covers new features soon after release | Medium to high (MVP, hands on) | Not yet known (search shows many pages of posts, so it is established) | Probably WordPress (the paging URLs look like a block theme), so `https://intunestuff.com/feed/` | Assumption, blocked |
| 9 | Peter van der Woude (`petervanderwoude.nl`) | Intune, Windows Autopatch, update rings, Windows device identity. Long running, careful posts | Medium. Strong on behaviour changes with exact detail, usually after release | High (Assumption: long record, not audited here) | A few a month (Assumption) | Not WordPress by URL shape (`/post/category/...`), so likely `https://petervanderwoude.nl/index.xml` or `/feed.xml`. Not known | Assumption, blocked. Find the real feed link in the page head |
| 10 | oofhours (Michael Niehaus) | Windows deployment, Autopilot, Windows Update for Business. Worked on Autopilot at Microsoft before leaving | Often early, with accurate detail on behaviour changes | High on technical content (Assumption, from memory) | A few a month | WordPress, pattern `https://oofhours.com/feed/` | Assumption, blocked |
| 11 | Patch My PC blog (`patchmypc.com/blog`) | Third party app patching, Intune and Configuration Manager, Windows Autopatch guides, Patch Tuesday posts | Medium to late. Often a vendor angle: useful guides and release news, with product marketing mixed in | Medium (a software vendor, so check claims against Microsoft docs; their own product notes are reliable about their product) | Several a month (Assumption) | Probably WordPress, `https://patchmypc.com/feed` | Assumption, blocked. Also has a `/news` page |
| 12 | Microsoft Security blog | Defender announcements, threat research, product news | Medium. Mixed with threat intelligence, so a keyword filter is needed for Defender for Endpoint | High (official) | Several a week | RSS `https://www.microsoft.com/en-us/security/blog/feed/` | **Verified.** RSS, newest item dated 3 Dec 2026 |

The set is 12 instead of about 10 because four more sources were worth adding. If a smaller start is wanted, drop 11 (vendor angle) and 12 (broad security, filter needed) first.

Why these: items 1 to 3 and 5 give breadth and official origin. Item 4 is a cheap human curated sweep. Item 6 is the earliest raw signal for APIs. Items 7 to 10 are the best independent Intune and Autopilot voices. Items 11 and 12 add patching and Defender coverage.

Everything from items 4 and 7 to 11 stays labelled "reported, not yet confirmed". Items 1 to 3, 5, 6 and 12 are official in origin, but per the design they are still labelled until the slow lane confirms them against a docs page, because the roadmap in particular lists plans that move.

**Add when the identity slice starts:** Microsoft Entra Blog on Tech Community (board id Not yet known, look it up). Moved out of the starter set because the first slice is endpoint management.

## Not found

- **Daniel Engberg** (`https://www.danielengberg.com/`, the address the owner gave, with a Ghost newsletter style tracking parameter): the searches in this session returned nothing for this site or author, and the site was not reachable from the sandbox. Unverified. Not yet known what it covers, how often it posts or whether it has a feed (if the site runs Ghost, `/rss/` is the usual path, Assumption). Not ranked. Included in the home server check below.

## YouTube

The owner named three channels: Rubix (`@getrubix`), Bearded365Guy (`@bearded365guy`) and NTFAQGuy (`@NTFAQGuy`). The sandbox could not reach youtube.com, so nothing about the channels themselves was read.

### Companion blogs

| Channel | Companion blog found? |
|---|---|
| Rubix | **Yes.** A blog exists (found at `getrubix.squarespace.com/blog`, which suggests a Squarespace site; `getrubix.com` itself not checked). The posts in the search results are a beginner "Getting started with Intune" series, so it is a written guide rather than news. Squarespace blogs normally offer a feed by adding `?format=rss` to the blog address (Assumption, not tested) |
| Bearded365Guy | **Yes, but stale** (the owner, 3 Dec 2026: last post September 2025). My searches did not find it. Treat as video feed only, with the blog as a low priority source |
| NTFAQGuy | **Yes, but stale** (the owner, 3 Dec 2026: both YouTubers have blogs that do not appear to be updated). Exact last post date Not yet known. My searches did not find it. Treat as video feed only. Do not assume the identity of the person from the handle |

Net result: only Rubix has a blog that is plausibly worth polling (a beginner series, not news). The Bearded365Guy and NTFAQGuy blogs are stale, so those two channels are video feed only, which makes them a "something new exists" signal with title and description and nothing more. Their blogs go in at the lowest priority, mainly so a revival is noticed, and cost almost nothing to poll.

### Detecting new videos: channel RSS feeds

- Every channel has a feed at `https://www.youtube.com/feeds/videos.xml?channel_id=UC...`. It needs the channel id (starts with UC), not the @handle. Resolving a handle to an id needs a page read or the API. Not tested, host blocked (**Assumption**).
- The feed gives title, link, publish date and the video description. That is enough to notice a new video and summarise from the title and description.
- **Risk, reported:** search results show recent forum threads (Google AI developer forum, n8n community) titled "YouTube RSS feed endpoint returns 404 errors", and other tools have had to fix feed breakage. I did not read them, so I do not know how widespread or how long lasting it is. Treat the feed as useful but possibly flaky, and have the reader log and tolerate 404s.
- Official alternative: the YouTube Data API v3 (`videos.list`, `playlistItems.list`). It needs an API key and has a free daily quota (Assumption: 10,000 units a day, not checked). Against the project's preference for no tokens, but an API key is a lighter thing than an account token. Only needed if the feed proves unreliable.

### Options for "watching" a video

| Option | What it gives | Terms and risk | Verdict |
|---|---|---|---|
| A. Title and description only (from the feed) | Enough to say "new video about X exists". Little content | Clean. The feed is a published interface | **Do this.** Label "reported, not yet confirmed" and never present the summary as the video's content |
| B. Use the channel's companion blog or written guide | Real content, citable | Normal blog terms (see below) | **Preferred where it exists.** Rubix is the only confirmed one so far |
| C. Auto-captions or transcripts pulled by a script or third party scraper | The spoken content, as text | YouTube's terms generally restrict automated access to its service other than through its official API or with permission (Assumption, from the developer policy pages that the search returned, not read in full). Scraper services exist but sit in a grey area, and break often. The official captions download endpoint is, as far as I know, limited to the video owner or people the owner authorised (Assumption) | **Not in the automated pipeline.** Too fragile, and unclear terms are a bad base for a project that may become public |
| D. A person gets the transcript | The owner opens a video, uses YouTube's own transcript panel, pastes the text, and Claude summarises it for a note | Personal use of a pasted transcript for a private summary is low risk. Do not republish the transcript | **Fine as a manual step** for the few videos that matter. Do not build on it |
| E. A model "watches" the video directly | Claude cannot take video or audio from a link. Some other models can take a YouTube link; not evaluated here | Needs another vendor, and downloading video from YouTube to process it conflicts with its terms | **Skip for now.** Revisit only if the project adds a second model on purpose |
| F. Ask the channel owner for transcripts or a feed | Clean and permitted | Takes a person and a polite message. Many creators are happy to share | **Worth trying for one or two favourite channels** if their content proves valuable. The owner would need to send it |

Recommendation: A for detection, B where a blog exists, D by hand for the rare video worth a deep read, and C and E left out. YouTube channels are then a "something new exists" signal, not a content source. That is honest about what we can read. If the channels turn out to carry content that is nowhere else, the right fix is F, not scraping.

## Reddit: recommend dropping it from the automated lane

The owner listed r/Intune, r/sysadmin, r/Office365 and roundup posters. The search for Reddit's terms returned a significant change, reported by several outlets (TechCrunch, Slashdot, TechRepublic and others, headlines only, articles not read in full here):

- Reddit announced it is ending its RSS feeds on **13 November 2026** and shutting its public API by **March 2027**, citing AI scraping.

If that is right, then as of today the free feeds no longer work and the API has a short life. Treat as **Assumption until tested** (Reddit was blocked from the sandbox, so the feed could not be curled). The test is one curl from the home server.

Recommendation: do not build the automated lane on Reddit. Reddit also has the weakest reliability (anecdotes, guesses). Its value is catching early "this broke for everyone" threads, which a human can do by reading r/Intune now and then. If the owner wants it automated later, options are a paid or approved API use (cost and terms to check) or a roundup poster whose post is also published elsewhere. Browser scraping is out, both against the preference for feeds and likely against Reddit's terms.

## Other sources considered, and why they are not in the starter set

| Source | Why not now |
|---|---|
| Learn "What's new" pages (Intune, Entra) | This is the slow lane, not the fast lane. Already planned as confirmation. The owner says it lags about a month |
| Microsoft 365 Message Center in the admin portal, or the Graph `serviceAnnouncement` API | Needs a tenant and an API permission (a token). The project prefers no tokens. Item 5 gives the same content without one |
| Windows IT Pro blog, Microsoft Defender XDR blog, Microsoft Entra ID release notes | Good official sources for the next widening. Board ids and feed URLs not checked |
| `msendpointmgr.com`, Jannik Reinhard, Nickolaj Andersen | Strong MVP voices (Assumption, from memory). Add after the first set proves the pipeline. They write mostly how-to, so lower urgency |
| Tech Community "MVP's favorite content" and "Essential Intune reading list" posts | Useful for discovering more blogs. Search results confirm the posts exist. Not a feed to poll, a source to mine once |
| GitHub releases for Azure PowerShell, Azure CLI, Graph PowerShell SDK | Useful later for the Azure and PowerShell material. Not the endpoint management slice |
| Podcasts | Hard to read automatically, slow to get value from. Skip for the fast lane, same reasoning as YouTube options C and E |
| Mastodon and X | Fast but noisy and increasingly restricted access. Skip |

## Terms that limit automated reading

None of these were read in full. Treat as **Not yet known** until checked, apart from the general approach.

- **Microsoft feeds** (roadmap, Tech Community, security blog): published as RSS so reading by feed reader is the intended use. Microsoft content is copyrighted. Safe approach: store headline, link, date, and our own short summary. Do not republish posts.
- **Independent blogs and newsletters** (including the four added later): the author owns the text. Same approach: link, headline and our own summary only, keep the user agent honest and the polling gentle (once or twice a day with conditional requests).
- **Patch My PC**: a company blog, same approach. Do not copy their guides.
- **`mc.merill.net`**: a personal project. Check its `about` page and `llms.txt` for stated rules before heavy use. A polite daily poll of the RSS is normal reader behaviour.
- **GitHub**: public repos are readable. Unauthenticated Atom feeds are rate limited but a handful of feeds once an hour is fine.
- **YouTube**: see the options table. The feed is fine for detection. Transcript pulling is the risky part.
- **Reddit**: see above. Do not scrape.

General rules for the fast lane reader, whatever the source: one fetch a day per feed by default, send ETag or If-Modified-Since, identify the bot, back off on errors, keep only title, link, date and a short original summary, and never present a reported item as confirmed.

## Open questions for the owner

1. Is Andrew Taylor's Intune Newsletter the one you meant, alongside intunestuff.com? Recommendation: both are in the set.
2. Daniel Engberg: what does the site cover? Search found nothing and the address was not reachable here. Recommendation: leave it unranked until a check from an unrestricted machine shows what it is.
3. YouTube: agree that channels are a "new video exists" signal, with content only from companion blogs or transcripts you paste yourself? Recommendation: yes. Blog status is settled by your answer: stale for Bearded365Guy and NTFAQGuy.
4. Reddit: agree to drop it from automation and read it by hand? Recommendation: yes.
5. Are you happy to rely on a community archive (`mc.merill.net`) as a fast lane source? Recommendation: yes, it is only an early signal that the slow lane confirms.

## Next steps (small, can run on any unrestricted machine)

1. Curl every feed URL marked Assumption, record status, item count and newest date in this file. For petervanderwoude.nl, Rubix and danielengberg.com, find the real feed link in the page head and note what the site covers. About 20 minutes.
2. Curl Reddit's RSS once, to settle the 13 November claim.
3. Resolve the three YouTube channel ids and fetch each channel feed once, to see if the 404 reports affect them.
4. Measure the lead time: take 10 recent Intune changes from Learn "What's new" and find the first date each appeared in the sources above. This replaces the "about a month" guess with a number and shows which sources earn their place.
5. Look up the Entra and Defender for Endpoint board ids on Tech Community and add them.
