# Content model

What kinds of content the hub holds, which fields each kind has, how we keep it accurate and current, where screenshots and videos live, and how agents produce it. This is the foundation the site framework decision (`docs/decisions/0001-site-framework.md`) waits on.

Status: decided in part, 3 Dec 2026. The owner answered the three decisions in section 10; the rest of the model is ours to refine under the operating model's tiers. Written to be framework neutral: everything here is plain files with a checkable shape, so any site tool can read it, and swapping tools later does not touch the content.

Labels used throughout: **Known** (we checked), **Assumption** (we believe it, not verified), **Not yet known** (needs an answer). Anything about Microsoft licences, tenant programmes, prices and limits is an Assumption until someone checks the source.

## 1. Principles

1. **Content is plain files in the repo.** One item, one folder. No database, no CMS. Anyone (or any agent) can read and edit it, and git history is the audit trail.
2. **No hand-kept index files.** Lists, menus, search and "related" blocks are generated from the items. This removes the main collision problem when several agents write at once.
3. **Every factual claim has a source or a test.** A guide that says "click Conditional Access, then Policies" must point at where that came from, or at the date someone did it in a real tenant.
4. **Visitors can see how much to trust it.** Each item shows a trust label (section 5), never an implied "this is correct".
5. **Original writing.** We link to Microsoft Learn, blogs and Reddit and add our own explanation. We do not copy their text, room stories or screenshots.
6. **Stale is a state, not a surprise.** Every item has a review date, and a scheduled check flags overdue items.
7. **Small, boring schemas.** Each type has few required fields. Optional fields are added only when a real item needs them.

## 2. The content types

| Type | What it is | Example | Needs a tenant to produce? |
| --- | --- | --- | --- |
| **Room** | Escape room puzzle set, played in the browser | The Locked Mailbox | No (simulated), but facts are checked against docs |
| **Guide** | Click-by-click portal walkthrough with screenshots, gifs or video | Create a Conditional Access policy that blocks legacy sign-in | Yes for screenshots and "tested" label; no for a docs-only draft |
| **Recipe** | Automation that can be copied and run: PowerShell, Graph, Bicep, Key Vault, OIDC and workload identity | Deploy from GitHub Actions to Azure with OIDC, no stored secrets | Yes. A recipe nobody ran must not be labelled tested |
| **Checklist** | Review list with pass or fail items: tenant baseline review, Defender sanity check | Baseline review for a new Microsoft 365 tenant | Mostly no; each item links to a Guide that shows how to check |
| **Setup** | A whole tenant setup blueprint: ordered steps across services, linking Guides, Recipes and Checklists | Set up a small business tenant from scratch | Yes for the tested label |
| **Explainer** | Concept page for the Learn section: what it is, why, how it fits | How Conditional Access evaluates a sign-in | No |
| **Note** | Curated pointer to outside knowledge (blog, Reddit, talk) with our own summary and a caveat | "Why this tip about X is true only for Y" | No |
| **Path** | Ordered collection of items for a goal or exam | Entra fundamentals path, SC-300 map | No |
| **Source** | A record of one external page we rely on (a Microsoft Learn article, a doc page) | One Learn page, with retrieval date | No |
| **Media** | A screenshot, gif or video with its own metadata | Entra sign-in logs screenshot | Yes (made from a demo or lab tenant) |

Not yet types, parked: **Tool** (interactive browser tools like the sign-in investigator on the reference site) and **Change** (dated Microsoft retirements and deadlines). Both are plausible later. They need decisions about code and about who tracks Microsoft announcements. Not yet known: whether the owner wants either.

How types relate: Setups contain Guides, Recipes and Checklists. Rooms link out to Explainers and Guides ("learn it properly"). Paths order anything. Sources and Media are referenced by id and never stand alone on the site.

## 3. Fields

### 3.1 Fields every item has (the common core)

| Field | Meaning | Rule |
| --- | --- | --- |
| `schema` | Version of this type's form, for example `guide/1` | Required. Lets us migrate old items |
| `id` | Stable slug, for example `ca-block-legacy-auth` | Required. Unique across the type. Never reused, never changed (a rename adds an old id to `aliases`) |
| `type` | One of the types above | Required |
| `title` | Human title | Required |
| `summary` | One or two plain sentences, used on cards and in search | Required |
| `status` | `draft`, `in-review`, `published`, `stale`, `retired` | Required (section 4) |
| `services` | Product areas: `entra`, `exchange`, `intune`, `sharepoint`, `defender`, `purview`, `azure`, `teams`, `powershell`, `graph` and so on | Required, from a fixed list we keep in one file |
| `topics` | Free-ish tags, controlled list over time | Optional |
| `level` | `beginner`, `intermediate`, `advanced` | Required for Room, Guide, Recipe, Explainer |
| `exams` | Exam codes the item helps with, for example `SC-300` | Optional. Assumption: exam code lists change; treat them as hints, not promises |
| `estMinutes` | How long it takes a reader | Required for Room, Guide, Recipe |
| `sources` | List of `{id, url, retrieved, supports}` (section 3.3) | Required for every type except Room puzzle text that is pure story |
| `verification` | Trust record (section 5) | Required once `status` is `in-review` or later |
| `reviewEveryDays` | How often to recheck | Defaults by type (section 6) |
| `related` | Ids of related items | Optional. Reverse links are generated |
| `aliases` | Old ids and old addresses | Optional |
| `authors` | Who wrote or last changed it: `human` or `agent` plus a session or PR reference | Required. Shown on request, not prominently |
| `created`, `updated` | Dates | Required, `updated` set by the check |

### 3.2 Fields specific to each type

**Room** (keeps the existing engine format in `docs/engine.md` and `docs/design/room-schema.md`; those stay the source of truth for puzzles). Adds only the common core fields on top of `title`, `intro`, `outro`, `takeaways`, `puzzles`. The engine ignores fields it does not know, so nothing breaks.

**Guide**

| Field | Meaning |
| --- | --- |
| `goal` | The outcome in one line ("Legacy sign-in is blocked for everyone except break-glass accounts") |
| `prerequisites` | Roles, licences and things that must already exist. Each is `{what, why}` |
| `portal` | Which portal: `entra`, `exchange-admin`, `intune`, `defender`, `purview`, `azure-portal`, `teams-admin`, `m365-admin` |
| `capturedAgainst` | `{date, portalNote}`: when the UI was captured and any visible version hint. Portals change often; this is how we know screenshots may be old |
| `steps` | Ordered list; each step is `{do, where, expect, media, note, source}`. `do` is the action, `where` is the click path as text ("Protection > Conditional Access > Policies"), `expect` is what the reader should see, `media` is a Media id, `source` is a source id |
| `undo` | How to reverse it. Required when the guide changes something |
| `risks` | What can go wrong (lock yourself out, cost, data loss) |
| `verifyIt` | How the reader proves it worked |

**Recipe**

| Field | Meaning |
| --- | --- |
| `goal`, `prerequisites`, `risks`, `undo`, `verifyIt` | As Guide |
| `language` | `powershell`, `bicep`, `azure-cli`, `graph`, `yaml` and so on |
| `files` | Code files kept beside the item (`recipe.ps1`, `main.bicep`). Code is a file, not buried in prose, so it can be linted |
| `runs` | List of test runs: `{date, tenantRef, tool, toolVersion, result, logNote}`. This is the tested evidence |
| `secretsPolicy` | Statement that no secret appears in the files, and how the recipe avoids storing one |

**Checklist**

| Field | Meaning |
| --- | --- |
| `scope` | What it reviews (tenant baseline, Defender health, Exchange hygiene) |
| `items` | List of `{id, check, whyItMatters, howToCheck, good, bad, severity, guide}`. `guide` links a Guide or Recipe |
| `frequency` | Suggested review rhythm for the reader |

**Setup**

| Field | Meaning |
| --- | --- |
| `audience` | Who it suits (home lab, small business, school) |
| `phases` | Ordered `{title, items}` where items are ids of Guides, Recipes and Checklists |
| `licencesNeeded` | Licence assumptions, each labelled Known or Assumption |

**Ids.** Item ids are unique within their type. Where an item references another (`related`, `Path.items`, `Setup.phases`) it writes `type/id`, for example `guide/ca-block-legacy-auth`. A `sources` id such as `s1` is local to the item that lists it. A Source record is cited by `source/<id>` (for example in `learnMore`).

**Source and Media are support records.** They carry `id`, `type`, `status` (`active` or `retired`) and their own fields only. The common core, trust labels and lifecycle apply to the other eight types.

**Rooms and the common core.** Existing room files use `service` and `difficulty`, and the room list keeps `summary` in `content/rooms/index.json`. Mapping: `service` becomes `services` (a list), `difficulty` becomes `level`, `tagline` or the index `summary` becomes `summary`. Until a migration lane does this, the validator treats the old names as accepted. `index.json` is hand kept today and is replaced by a generated index when that lane lands.

**Setups and Recipes.** A Setup may publish only if every Recipe it lists is published. A Recipe cannot hold Level 1 alone: it needs a test run to publish at all.

**Explainer**: `body` in prose, `keyIdeas` (3 to 6 bullets), `commonMistakes`, `learnMore` (source ids).

**Note**

| Field | Meaning |
| --- | --- |
| `origin` | `{kind: blog or reddit or talk or other, url, author, date}` |
| `ourSummary` | Our own words, short |
| `caveat` | When it is wrong or does not apply |
| `claimStatus` | `unverified`, `confirmed-in-docs`, `confirmed-in-test`, `contradicted` |
| `curatedBy` | A person. Assumption from the owner's earlier message: Reddit stays manual curation, so no scraping, and a human adds each Note |

**Path**: `goal`, `items` (ordered ids), `examMap` (optional, which exam objective each item serves).

**Source**: `url`, `title`, `publisher` (`microsoft-learn`, `microsoft-docs`, `blog`, `reddit`), `retrieved`, `learnedDate` (the page's own last-updated date if shown), `licenceNote`, `contentHash` (hash of the text we read, so a later fetch can tell it changed). Not yet known: whether we can fetch Microsoft Learn pages automatically at scale and reliably. See section 6.

**Media**: `id`, `kind` (`screenshot`, `gif`, `video`, `diagram`), `file` or `externalUrl`, `alt` (text description, required), `caption`, `capturedOn`, `capturedFrom` (`demo-tenant`, `lab-tenant`, `synthetic`, `diagram`), `redactionChecked` (yes or no, who), `usedBy` (generated), `sizeBytes`.

### 3.3 Sources inside an item

```
sources:
  - id: s1
    url: https://learn.microsoft.com/...
    retrieved: 2026-12-03
    supports: "Legacy authentication can be blocked with a Conditional Access policy"
```

A step or checklist item points at `s1`. This is the lightweight version of "every claim has a source". A heavier version (a list of individual claims, each tied to a quote) is possible later and is listed in the unknowns.

## 4. Status lifecycle

```
draft -> in-review -> published -> stale -> (refreshed: in-review -> published) or retired
```

| Status | Meaning | Visible to visitors? |
| --- | --- | --- |
| `draft` | Being written, not yet audited | No (private preview only) |
| `in-review` | Audit open | No |
| `published` | Audited, has a trust label, inside its review window | Yes in the private preview. Public visibility stays an ask-first launch decision |
| `stale` | Past `reviewEveryDays`, or a source changed | Yes, with a visible "may be out of date" banner, until refreshed |
| `retired` | Removed on purpose (feature gone, replaced) | No, address redirects to its replacement |

Rules the checks will enforce (planned; today only `content/validate.py` exists, and it checks rooms): no `published` item without `verification`; no `published` Recipe without at least one `runs` entry; no `published` Guide that changes settings without `undo`; every Media has `alt`.

## 5. Accuracy: trust levels and the evidence behind them

Every published item carries a `verification` record and shows one of these labels to visitors.

| Level | Label shown | What it needs behind it |
| --- | --- | --- |
| 1 | **Checked against Microsoft docs** | Independent auditor read the cited Microsoft pages and confirmed each claim, dated |
| 2 | **Tested in a tenant** | Level 1, plus someone followed it in a demo or lab tenant, dated, with what version of the UI or tool |
| 3 | **Community knowledge, not verified** | Notes only. Our summary of an outside source with caveats |

```
verification:
  level: 2
  checkedOn: 2026-12-03
  checkedBy: "auditor (agent session) / owner"
  method: "docs read + followed in demo tenant"
  tenantRef: "demo-tenant-1"        # which tenant, never its real name or id
  uiNote: "Entra admin center, as of this date"
  nextReview: 2027-03-03
```

How the levels are earned:

- **Level 1 audit.** A different session from the author reads each cited source and marks every step or claim supported, partly supported, or unsupported. Unsupported claims are fixed or removed before merge. This is already the rule in the operating model for content PRs.
- **Level 2 test.** Needs a tenant (section 8). The test is done by following only the written steps, not from memory. Failing steps are fixed and re-tested. Screenshots come from that run.
- **Never silently upgrade.** An edit that changes a step resets the item to `in-review`, because the old label no longer applies.

Rooms are a special case. A room is fiction around real facts. The room's story is not audited, but every technical statement in its puzzles, hints and explanations is, and `learning.docs` links are checked to resolve.

## 6. Keeping it current

Why this needs a plan: portal screens and menus change often, features are renamed, and Microsoft retires things. Wrong admin advice is the worst failure a learning site can have (operating model, section 5).

Default review rhythm (Assumption, to tune after real data):

| Type | Default `reviewEveryDays` | Why |
| --- | --- | --- |
| Guide, Recipe, Setup | 90 | Portal UI and tool versions move fastest |
| Checklist | 120 | Slower than step-by-step but depends on defaults that change |
| Explainer | 180 | Concepts change slowly |
| Room | 180 | Facts checked, story stable |
| Note | 90 | Outside claims age badly |
| Path | on change | Generated from items |

Scheduled checks (a weekly job, once the operating-model board and CI exist):

1. **Overdue list.** Items past their review date become `stale` automatically and open a refresh issue.
2. **Link check.** Every source URL and `learnLinks` link is fetched. Broken ones flag the item.
3. **Source change check.** Re-fetch each Source, compare `contentHash`, and flag items that cite a changed source. Not yet known: how reliable this is for Microsoft Learn pages, how much page chrome changes the hash, and whether fetching at scale is allowed. A trial is needed before relying on it. Fallback if it is noisy: compare only the page's own "last updated" date, or hash only the main text.
4. **Screenshot age.** Guides whose `capturedAgainst.date` is older than 90 days are flagged for re-capture (an agent with a browser and a demo tenant can do this, section 7).
5. **Coverage report.** Which Microsoft Learn exam objectives and products have items, which have none (see 6.1).

### 6.1 Covering "all of Microsoft Learn" without copying it

"Coverage of all of MS Learn" is huge. The model handles it as a coverage map, not as copied content:

- A **coverage matrix** file lists Learn products and exam objectives (rows) and our items that serve them (columns). It is generated from `services`, `exams`, and `sources`.
- Learn pages we rely on are **Source** records. We link to them and add what Learn does not: scenarios, click-by-click with real screenshots, tested recipes, gotchas.
- Assumption (verify before relying): Microsoft Learn text is licensed in a way that allows reuse with attribution, but we should not rely on that. We write our own text and link.
- Not yet known: how many objectives exist across the exams we care about. First job of the coverage lane is to count them, so the size of "all of Learn" is a number, not a feeling.

## 7. Media: screenshots, gifs, video

What we know: the escape rooms do not need media. Guides do. A click-by-click guide for one task can have 10 to 25 screenshots. Gifs and video are much larger than screenshots.

Rules that hold under any storage choice:

1. **Source of truth is a file, plus a Media record.** Alt text is required.
2. **Only from demo or lab tenants, or synthetic data.** Never from a real production tenant (see section 8). Every screenshot gets a redaction check (names, tenant ids, email addresses, IP addresses, tokens), because a screenshot can leak things text does not.
3. **Capture is repeatable.** A Guide stores enough in `steps` that an agent with a browser can re-capture it. Not yet known: how well automated capture works against Microsoft portals (sign-in, MFA, bot detection, dynamic pages). This needs a trial; the first guides will be captured semi-manually.
4. **Formats.** Screenshots as PNG or WebP, gifs only for short interactions, longer demos as video (MP4 or WebM) with a poster image and text captions. Cap sizes (Assumption, tune later): screenshot under 300 KB, gif under 2 MB, video hosted outside git.
5. **Accessibility.** Alt text on images, captions and a text transcript for video. The text steps are always the main content; media supports them.
6. **Licence.** Screenshots of Microsoft's portals show Microsoft's UI. Not yet known: the exact reuse terms. This is a question for the owner and should be checked before any public launch. Private preview is unaffected.

Where files live (a decision for the owner, section 10, decision 3):

| Option | In plain words | Good | Cost |
| --- | --- | --- | --- |
| A. Everything in the repo, beside the item | Screenshots, gifs and small videos committed next to each guide | Simplest; versions with the text; no extra account | Repo grows large over time; git is poor at big binary files; slow clones for agents |
| B. Screenshots in the repo, video elsewhere | Small images stay with the item; videos live on a file host and the item stores a link | Keeps the repo light; text and images stay together | Needs a host and an account for video; links can break |
| C. All media on a file host, repo keeps only records | The repo holds Media records with addresses, files sit on object storage | Repo stays tiny | Needs an account and upload step for every image; harder for an agent to preview a PR |

Which host: Not yet known. Managed object storage or static host assets are candidates; verify current free limits and egress terms before choosing. Unlisted YouTube is another option for video; its terms and long-term fit are not assessed here.

Recommendation: **B**. Reason (named facts): screenshots are small and are the thing that must stay in step with the text, while video is the only large item and is the least frequent. The repo stays light, agents can review images in a PR, and the video host can be added later without changing the model, because a video is already a Media record with `externalUrl`. If screenshot volume grows far beyond this model's assumptions, move to C; a script can do that move.

## 8. Testing tenant

Guides, Recipes and Setups cannot reach Level 2 without a Microsoft 365 or Azure tenant we are allowed to click around in.

Not yet known:
- When the demo tenant arrives and which licences it includes.
- Whether the Microsoft 365 Developer Program is open to the owner's account type today (Assumption: eligibility has tightened in recent years; verify at the source before planning on it).
- What licences a free or trial tenant includes, which decides which Defender and Purview content can be tested at all.

Until a tenant exists: Guides can be written and audited to Level 1 and clearly labelled that way. They are drafted with screenshots deferred, not faked. Recipes cannot be published at all without a test run.

Rule: never test or capture in a production tenant, and never put a tenant's real name, ids, users or domains in content. Content uses the fictional Contoso names already used in the rooms.

## 9. How agents produce content

This extends the operating model (roles, lanes, review) to content.

### 9.1 Item lifecycle as work

1. **Brief.** A backlog issue says: type, working title, services, level, the Microsoft pages to start from, and any known constraints. It states whether a tenant is needed for this item.
2. **Draft lane (Sonnet class).** Reads the sources through Reader subagents, writes the item to the schema, runs the local validator, opens a draft PR. Status `draft`.
3. **Audit lane (a different session, strongest model).** Checks each claim against the cited source, lists findings by severity, marks the item Level 1 or sends it back. Status `in-review` while open.
4. **Test lane (when a tenant exists).** Follows the steps cold, captures Media, records `runs` or the Level 2 record. Optional per item.
5. **Merge.** Per the operating model: green checks, independent review passed, auto-merge for content on day one.
6. **Refresh lane.** Triggered by the weekly checks. Re-reads sources, re-tests if needed, bumps dates.

### 9.2 Batches

Agents write items in batches by theme (for example ten Conditional Access guides). Rules:

- One lane, one item per PR, so audits stay small. A batch is a set of issues, not a mega-PR.
- Items in a batch share a Setup or Path so they are written to fit together.
- A batch always ends with a coverage report update.

### 9.3 Guardrails specific to content

- No fabricated sources, screenshots, quotes or test runs. A missing fact is written as a gap with an open question, not guessed.
- The validator will reject em and en dashes (as `content/validate.py` already does for rooms), missing alt text, missing sources, and published items with no verification.
- No secrets, tokens, tenant ids or real user data in any file.
- Outside material (blogs, Reddit) enters only as a Note with a human curator, link, short own-words summary, and caveat. No copying text.
- Wrong admin advice is treated as a bug with severity: a step that can lock admins out or delete data gets an `undo`, a `risks` entry and a mandatory audit finding if missing.

### 9.4 Layout (framework neutral)

```
content/
  schema/            # one machine-readable form per type
  vocab/             # services.yaml, portals.yaml, exams.yaml (the fixed lists)
  rooms/<id>.json    # room files keep their puzzle format; the common core fields are added (see note below)
  guides/<id>/index.md        # YAML front matter + prose
  guides/<id>/media/...       # item-local screenshots
  recipes/<id>/index.md, recipe.ps1, main.bicep ...
  checklists/<id>.yaml
  setups/<id>.yaml
  explainers/<id>.md
  notes/<id>.md
  paths/<id>.yaml
  sources/<id>.yaml
  media/<id>.yaml    # records for items not stored beside one guide
```

Format choices and why (these are tell-after choices under the operating model, listed here so nothing hides):

- **Markdown with a YAML header** for prose-heavy types (Guide, Recipe, Explainer, Note). Every site tool reads it; agents edit prose and diffs stay readable.
- **YAML** for structured lists (Checklist, Setup, Path, Source, Media).
- **JSON** stays for Rooms, because the engine reads it and five rooms exist.
- **One item per folder or file.** Collisions drop to the case where two agents edit the same item.
- Generated indexes live outside `content/` (or in a build output), never hand edited.

Assumption: these formats are readable by every candidate site tool. This is Known for Markdown and YAML in the tools listed in decision 0001, not tested end to end. The trial in that decision should confirm it.

## 10. Decisions for the owner

Answered by the owner on 3 Dec 2026. Also recorded in `docs/decisions/0002-content-model.md`.

1. **Publish items that are checked against Microsoft docs but not tested in a tenant?** Yes. They carry the label "Checked against Microsoft docs". Recipes stay unpublished until someone has run them.
2. **Which tenant do we test in?** A demo tenant, still to be arranged. The rules in section 8 still apply: no real names, ids or users in content, and no screenshots from a production tenant. Not yet known: when it arrives and which licences it has, which decides what Defender and Purview content can be tested.
3. **Where do screenshots and videos live?** Option B: screenshots in the repo beside the item. Video is far-off backlog work, with one possible exception: video for the Play part of the project. The video host is chosen when that work starts.

What we decided without asking (tell after): folder layout, Markdown and YAML as formats, fixed vocabulary lists, default review rhythms. Say "undo" to any of these.

## 11. Known unknowns, in one list

- Whether automated source change detection on Microsoft Learn pages is reliable and allowed (section 6).
- Whether automated screenshot capture works on Microsoft portals (section 7).
- Reuse terms for Microsoft UI screenshots, and for Learn text (sections 6.1 and 7).
- When the demo tenant arrives and which licences it includes (section 8).
- Whether a Tool type and a Change type are wanted (section 2).
- Review rhythm lengths, media size caps and exam objective counts are guesses until we have data.
- Claim-level sourcing may be needed later if step-level sources prove too coarse.
- Video hosting and cost are open until video work starts (decision 3).

## 12. What this unlocks

- Decision 0001 can be revisited. The questions it waited on are answered in sections 2, 4 and 9.4: content is Markdown, YAML and JSON files, several kinds of page, with a generated index and a validator. The remaining job for the framework trial is to confirm which tool reads these cleanly and builds the generated indexes.
- First backlog items after approval: schema files and validator for Guide and Checklist; a vocabulary file; three pilot Guides to Level 1; the coverage matrix skeleton; a trial of source-change detection; a trial of semi-automated screenshots.
