# Knowledge base record format

Issue #58. The four record shapes the knowledge base is made of, in plain words, with where they live and how the checks work. The files that machines read are in `content/schema/`. This page explains them. If the two ever disagree, the schema files win and this page is wrong.

Builds on the four layers in `docs/design/knowledge-base-and-tools.md` (layer 0 raw sources, layer 1 extracted facts, layer 2 curated knowledge, layer 3 products) and the Change Event proposal in `docs/design/change-tracking.md` section 4. Those two documents are on PR 44 and not yet on main, so links to them here are by name only.

Labels: **Known** (checked), **Assumption** (believed, not checked), **Not yet known**.

## 1. The four records at a glance

| Record | Layer | Written by | What it is | Folder |
| --- | --- | --- | --- | --- |
| Source pin | 0 | A script, reviewed | One public repo at one exact commit, with its licence and the credit text | `content/kb/pins/` |
| Fact | 1 | A script, reviewed | One small structured statement read out of a pinned file. No opinion | `content/kb/facts/` |
| Knowledge | 2 | An agent plus audit, or the owner | A judgment in our own words: a gotcha, a portal path, why something matters. Always shows its trust label | `content/kb/knowledge/` |
| Change Event | 1 or 2 | A collector script, then review | One thing a feed or a diff found that may change what we know | `content/kb/events/` |

One record is one JSON file named after its id (`graph-list-managed-devices.json`). No index files are kept by hand. Lists and links are generated from the records.

How they point at each other:

```
Change Event --affects--> Fact, Knowledge
Knowledge --basedOn--> Fact
Knowledge, Fact --source--> Source pin (repo, commit, licence, credit)
```

A product (room, guide, checklist) may state a technical fact only if a Fact or Knowledge record backs it. Products are not defined here.

## 2. Writing a reference to another record

A reference is `type/id`, for example `fact/graph-list-managed-devices` or `source-pin/memdocs-2026-12-03`. Inside a `source` the pin is written as its bare id, because the field already says it is a pin.

Ids are lower case words joined by hyphens, unique within their type, and never reused. The id is also the file name.

## 3. Fields every record has

| Field | Meaning |
| --- | --- |
| `schema` | The form and its version, for example `fact/1`. Lets us migrate old records |
| `type` | `source-pin`, `fact`, `knowledge` or `change-event`. Must match the folder |
| `id` | The record's name. Must match the file name |
| `sample` | Only on example records under `content/kb/samples/`. See section 9 |
| `services` | Product areas, from one fixed list in `content/schema/common.schema.json` (entra, exchange, intune, autopilot, defender, defender-endpoint, sharepoint, purview, azure, teams, powershell, graph, m365-admin). Add a value there first. Not on source pins |

`defender` is the wider Defender suite and `defender-endpoint` is Defender for Endpoint. Assumption: two values are enough for the first slice.

### Who counts as an author

Task #342, epic #280. This is the rule behind `authors` (knowledge records), `extracted.by` (facts) and the independence rule in `docs/design/audit-procedure.md` section 1: an auditor must be a different session or person than every author. It only works if the author field names who it was in a way a check can match.

What goes in the field (`kind` and `ref` of an actor, see `actor` in `content/schema/common.schema.json`):

| Who | `kind` | `ref` |
| --- | --- | --- |
| An agent session | `agent` | The session id written `session_<id>`, for example `session_01AbCdEf`. More words after it are allowed (`session_01AbCdEf, task 12`). Without a session id the audit check cannot tell two sessions apart |
| A person | `human` | Their GitHub login, nothing else, for example `Gnuminator` |
| A script | `script` | The script name and version, for example `extract_graph.py v1` |

Who is an author:

- A session or person that wrote or changed the meaning of the record is an author: the claim, the caveat, the sources, the trust label.
- A worker that only reformats (whitespace, key order, a rename of a field with the same meaning, a schema migration) is **not** an author. It does not go in `authors`, and it does not block that session from auditing the batch.
- A human editor **is** an author, even for a small wording change, because the wording is what an auditor checks.
- A session that only audited the record is not an author. The audit ledger names it as the auditor.
- The first session that writes the record is listed. A later session that changes the meaning adds itself. Nobody is removed from the list.

What the validator accepts today: a `human` ref must be a GitHub login (letters, digits and single hyphens, at most 39 characters). An `agent` or `script` ref is any text. Existing records use older wording such as `thread for issue 95, epic 83` and are still accepted. Not yet known: when to require `session_<id>` for agents. It needs those older refs rewritten first, which is a separate task. Until then `scripts/kb/audit-start.mjs` also finds a session in the commit message trailer of the record's git history.

This is consistent with the audit procedure: section 1 there says "check the `authors` field of each record. If the auditor's session is listed there, it must stop".

## 4. Source pin

A pin says: "we read this repo at this commit on this day, under this licence, and this is how we credit it." It holds the credit text once, so it cannot drift between records.

| Field | Meaning |
| --- | --- |
| `repo`, `branch` | Where it is, for example `MicrosoftDocs/memdocs` on `main` |
| `commit` | The full 40 character commit id we read. A pin without one is not a pin |
| `retrieved` | The day we read it |
| `status` | Required. `live` (open as far as we know), `closed-to-contributions` (readable, but Microsoft stopped taking changes or announced it) or `retired` (gone or private, only our pinned copy remains). Say in `notes` how we know, and whether it was read or only reported. See decision 0015 |
| `lastSeenLive` | Required. The last day we saw the repo publicly readable. Never before `retrieved`. The weekly check that keeps it current is a separate task (#106) |
| `pathScope` | Folders of the repo this pin covers. Records may cite only paths inside these |
| `licence` | The licence of the documentation text. `not-yet-known` is allowed and means the pin must not be relied on until someone reads the licence file |
| `licenceUrl` | Link to the licence, when known |
| `licenceCheck` | `read` if someone read the licence file at this commit, `assumption` if we are going by a README or the usual pattern |
| `attribution.credit` | Who we credit, in the exact words we will show |
| `attribution.sourceUrl` | Link to the repo |
| `attribution.changeNotice` | The sentence saying we changed the material |
| `storage` | A label for where the raw mirror lives. The raw files are not in this repo |
| `notes`, `created` | Free note and date |
| `pinKind` | Optional. `repo-commit` (the default, everything above) or `live-capture`, see below |

Live capture pins (`pinKind: live-capture`): for pages that exist in no repo copy, we keep the verbatim page text in one private file fetched on one day. The pin has no `repo`, `branch`, `commit`, `retrieved` or `lastSeenLive`. It has `pages` (every page in the file with its https address and optional `msDate`; a page outside learn.microsoft.com is allowed but must carry `publisher`, not microsoft-learn, and counts as a third-party source: Microsoft docs stay the source of truth, so any record may cite a third-party page, but a checked-against-docs or tested-in-tenant record needs at least one Microsoft source beside it. A claim that rests only on a third-party page must say so in its own text, for example [Third-party, not official]. That tag is a writing rule for the independent reader, not checked by code), `fetchedAt`, `sha256` of the file, `storage` and exactly one file in `pathScope`. `licence` must be `not-yet-known`, `licenceCheck` must be `assumption`, and the credit must say the text is private and not for republication. A knowledge record may cite a capture only with a source `url` that is one of the listed pages. A fact may not cite a capture. The file is not in this repo, so the hash proves identity only to someone who holds the file.

Why a separate pin and not credit text on every record: ten thousand facts from one repo share one commit. If the commit changes, we write a new pin and the diff between two pins is the change feed for that repo.

### When the source repo is no longer public

Microsoft is retiring public docs repos (see `docs/research/learn-retirement-routes.md`). A pin to a closed repo gives a reader a link they cannot open, so the credit must say so. The rule:

1. The credit text says plainly that the source repo is no longer public, that our copy is held privately, and which public fork the copy was taken from, with the fork's commit.
2. The `commit` stays the Microsoft commit the fork sits on (the sync merge), so the pin still names the exact text we read. The fork and its commit go in the credit and in `notes`.
3. `attribution.sourceUrl` points at the best address that still opens: the fork's repo, or the official Learn page for pages that still exist. Never leave a dead repo address as the only link.
4. `licenceCheck` stays `read` only if someone read the licence file in the copy we hold. Otherwise `assumption`.
5. Every Fact or Knowledge record still carries its own `url` to the published Learn page, so a reader can follow the credit to a page that opens even when the repo link does not.
6. If the closed repo had a licence note that disagrees with another (the MIT file versus CC-BY README case), say so in `notes`.

Example credit text for a closed repo (the commit shown is the one named in `docs/research/learn-retirement-routes.md`, and the fork is the one the copy was taken from):

> "Based on Microsoft Intune documentation, Copyright Microsoft Corporation, CC-BY-4.0. The Microsoft repo MicrosoftDocs/memdocs is no longer public. Our copy is held privately and was taken from the public fork merill/memdocs at commit 4b5429d (a Microsoft sync merge dated 2026-09-02). Changed by us: summarised and restructured."

Apply this to the memdocs and defender-docs pins when they are written. The defender-docs copy was taken from the fork Erfantls/defender-docs at commit 3d56088 (dated 2026-09-08), per the same note. Both short commit ids above are reported in that note and matched by `MANIFEST.md` at the root of the `m365-docs` repo. The full 40 character ids are on the "Full commit ids" line of that file: memdocs fork `4b5429df8b47046c6b251e572ee61199fb5d4a5d`, defender-docs fork `3d5608854e760090e1120514cb5774664690f7ec`. Copy them from there when the real pins are created. That the forks equal Microsoft's last public state is only good evidence (several unrelated forks agree), not checked further.

## 5. Source reference (inside a Fact or Knowledge record)

Every Fact and every Knowledge record carries at least one of these. It has two forms, and exactly one must be used.

| Field | Meaning |
| --- | --- |
| `pin` and `path` | A file in a pinned repo. `path` must be inside the pin's `pathScope` |
| `external` | A link we only point at and never copy: `title`, `publisher`, `retrieved`, optional `licenceNote` |
| `lines` | Optional line range, to find the passage again |
| `url` | Required. A link to the published page, so credit always has a link |
| `changes` | Required. `as-is`, `reworded`, `restructured` or `pointer-only`. This is the "say what you changed" part of CC-BY |

Rules:

- A Fact must use a pin. It is extracted from a pinned file, not from a blog.
- A Knowledge record may use `external` only while its trust label is `unverified` or `community`. Anything labelled as checked or tested must stand on pinned official sources.
- The CC-BY duties (credit, link, licence, note of changes) are met like this: credit and licence come from the pin, the link is the `url`, the change note is `changes` plus the pin's `changeNotice`. A later site or export must print all of these next to anything derived. Not yet built.
- This is working practice, not legal advice. Assumption: the repo licence governs repo files. Whether we may publish modified copies is a launch question and stays with the earlier decision to write our own words.

## 6. Fact (layer 1)

| Field | Meaning |
| --- | --- |
| `entity` | What it is about: `graph-operation`, `cmdlet`, `enum`, `error-code`, `role`, `kql-table`, `setting`, `other` |
| `subject` | The name someone would search for, exactly as the source writes it |
| `statement` | One plain sentence saying what the source states. No advice, no opinion |
| `data` | The structured values. The keys required depend on `entity`, see below |
| `source` | Section 5 |
| `sourceHash` | Optional sha256 of the source text we read, so a later run can see that it changed |
| `extracted` | `method` (script or agent-reading), `by` (script name and version, or agent session), `on` (date) |
| `flags` | Optional. Plausibility flags the extractor sets, each with a `code`, a `note` and sometimes the `permissions` it is about. Today one code exists: `read-permission-on-write-method`, set when a permission named `...Read...` (not `ReadWrite`) is listed for POST, PATCH, PUT or DELETE. A flag means "look at the source before relying on this". It never drops the grant |
| `status` | `extracted`, `reviewed` or `superseded` |
| `reviewedBy`, `reviewedOn` | Required once `reviewed`. Must be a different session or person than the extractor. Assumption: checked by reading, not enforced |
| `supersededBy` | Required once `superseded`. A `fact/id` |
| `created`, `updated` | Dates |

Required `data` keys by `entity`:

| Entity | Keys |
| --- | --- |
| `graph-operation` | `method`, `path`, `permissions` (list of `kind` delegated or application, `name`, optional `leastPrivileged`) |
| `cmdlet` | `module`, `parameters` (list of `name`, optional `type`, optional `required`) |
| `enum` | `of` (which property), `values` (list) |
| `error-code` | `code`, `meaning` |
| `role`, `kql-table`, `setting`, `other` | Free for now. Assumption: shapes for these are added when the first real facts of that kind show what they need. Adding a shape is a new schema version only if it breaks old records |

## 7. Knowledge (layer 2)

| Field | Meaning |
| --- | --- |
| `kind` | `gotcha`, `portal-path`, `behaviour`, `precedence`, `limit`, `availability`, `connection` or `overview` |
| `overview` | Only for kind `overview`, required there: a plain answer to what it is, when to use it, the main steps, what you need first and where people get caught. Parts: `asOf` (`sourceSnapshot`, and `liveCheck` with `status` not-yet-done or checked; a checked stamp has `date`, `method`, `verdict`, `reportSha`, `checkedBy`, `sourcesChecked`), `docsDisagree` (required, never empty: where the source pages conflict, or "None found in the pages read"), `whatItIs`, `whenToUse`, optional `alternatives` (`name`, `useWhen`), `steps`, `prerequisites` (roles and licences included), `pitfalls` (`text`, optional `record` that must also be in `related`), optional `troubleshooting`. `claim` is the one paragraph summary. Advice or inference that is not in a cited source is tagged in the text, for example [Advice, not in source] or [Inference]. That tag is a writing rule for the independent reader, not checked by code. An overview may not be `in-review` or `published` until `liveCheck.status` is checked, and the checker may not be an author |
| `title` | Human title |
| `claim` | The thing we are saying, in our own words, as plainly as possible |
| `caveat` | Required. When it is wrong or does not apply. If there are no known exceptions, say so. An empty caveat is never allowed |
| `basedOn` | Facts it rests on, written `fact/id`. May be empty for a pure portal observation |
| `sources` | One or more source references (section 5) |
| `trust` | The trust label and its evidence (below) |
| `tests` | Tenant test runs: `date`, `tenantRef`, `result` (pass, fail, partial), `note` |
| `status` | `draft`, `in-review`, `published`, `stale`, `retired`, as in the content model |
| `reviewEveryDays` | How often to recheck, 7 to 730. Content model defaults: 90 for portal paths and click steps, 180 for concepts. Assumption, tune with real data |
| `related` | Other records, `type/id` |
| `retiredBecause` | Required when `retired` |
| `authors` | Who wrote it: `kind` human or agent or script, and `ref` (session or PR) |
| `created`, `updated` | Dates |

Trust label, from `docs/design/content-model.md` section 5, plus one for work in progress:

| Label | What it needs behind it |
| --- | --- |
| `unverified` | Nothing. Cannot be `in-review` or `published` |
| `checked-against-docs` | `checkedOn`, `checkedBy`, `method`, `nextReview`. A different session read each cited source |
| `tested-in-tenant` | Everything above, plus `tenantRef` and `uiNote`, plus at least one `tests` entry with result `pass` |
| `community` | Our summary of an outside source, with a caveat. Not verified |

`tenantRef` is a nickname such as `demo-tenant-1`, never a real tenant name or id. An edit that changes the `claim` sends the record back to `in-review`, because the old label no longer applies.

## 8. Change Event

The shape from `docs/design/change-tracking.md` section 4, with the changes listed in section 10 below.

| Field | Meaning |
| --- | --- |
| `source` | Id of the feed, page or API that produced it, for example `intune-whats-new` |
| `sourceUrl` | Link to the item |
| `retrieved` | When we fetched it, date and time in UTC |
| `published` | The date the source gave |
| `title` | The source's title as given |
| `kind` | `new`, `changed`, `deprecation`, `retirement`, `action-required`, `other` |
| `effectiveDate`, `actionBy` | When it starts or ends, and the deadline for the reader, if the source says |
| `summary` | Our own words, short |
| `tier` | 1 official docs and release notes, 2 official blog or support, 3 community |
| `status` | `lead`, `confirmed`, `rejected`. A lead stays a lead until a tier 1 source confirms it |
| `confirmedBy` | Required once `confirmed`. A source reference to an official Microsoft docs source: a pin, or an external with publisher `microsoft-learn` |
| `firstSeen` | Optional. When we first saw it as a lead, date and time in UTC. Set once and never moved (`retrieved` changes on every fetch). One half of the lag number |
| `confirmedOn` | Required once `confirmed`. The date the official source confirmed it. Lag per source is `confirmedOn` minus `firstSeen` (`docs/design/change-tracking.md` section 3.1). Added by task #469; the validator does not yet check that `confirmedOn` is not before `firstSeen` |
| `pin` | Optional. When the event came from diffing a pinned file: the pin and path |
| `attribution` | `credit` and `licenceNote`. Required, so the duty travels with the record even for an RSS feed that has no pin. Write `Not yet known` where the terms are unread |
| `affects` | Records of ours that mention the changed thing, `type/id`. Empty at first |

## 9. Samples and what the checks do

Two example records of each type live in `content/kb/samples/`, on endpoint management topics (Intune compliance, Graph device endpoints, a Defender for Endpoint notice). They exist to prove the shapes and to be copied.

Important: **the samples are not knowledge.** Each carries `"sample": true`. The pin commit ids are placeholders (all zeros), the file paths inside the pinned repos are illustrative and were not looked up (this session could not read those repos), the licence of one repo is marked `not-yet-known`, the two Knowledge samples are labelled `unverified` on purpose, and the two events are invented. Real records live outside `samples/`, may not say `sample`, may not use the placeholder commit, and may not point at a sample.

Run `python3 content/validate_kb.py`. It is part of `npm run preflight`. It checks:

1. Every file matches its schema: required fields, allowed values, no unknown fields, the conditional rules (a reviewed Fact needs a reviewer, a checked label needs its evidence, a confirmed event needs a confirmation source).
2. The file name equals the id, the folder equals the type, ids are unique, no em or en dashes.
3. Every reference resolves: pins, `basedOn`, `related`, `affects`, `supersededBy`.
4. A cited path is inside the pin's `pathScope`.
5. A Fact uses a pin. External sources only for unverified or community knowledge.
6. `tested-in-tenant` has a passing test. `nextReview` is after `checkedOn`.
7. Real records never rely on samples.
8. Nothing sits in the wrong place. Every file under `content/kb/` must be `<pins|facts|knowledge|events>/<id>.json`, or the same under `samples/`. A nested folder, a misspelt folder, `.JSON`, or a stray file is an error, never skipped. Only `.gitkeep` is ignored.
9. Paths are plain. A cited path or a `pathScope` entry with `..`, `.`, an empty part, a leading slash or a backslash is an error, so a path cannot step out of the pin's scope.
10. A record of the wrong shape or with a wrong field type gets a readable error. Rules between records run only on records whose shape is valid.

The validator is plain Python with no packages, in the same spirit as `content/validate.py`. It reads the JSON Schema files and implements only the keywords they use, and refuses any keyword it does not know, so a schema cannot pass by accident. Tests for each rule are in `content/tests/test_validate_kb.py`.

Not checked yet: that a cited path really exists in the pinned repo, that a source hash matches, that a `reviewedBy` differs from the extractor, that a stale record shows the banner. These need the mirror (spike S10) and the site, and are for later issues.

## 10. Where this differs from earlier proposals

Told after, decision record `docs/decisions/0005-kb-record-format.md`.

| Earlier text | What this does | Why |
| --- | --- | --- |
| Change Event has no `schema`, `type`, `attribution`, `pin` | Adds them | Same version and type fields as every other record. `attribution` is needed by the CC-BY duty. `pin` ties a diff-found event to its commit |
| Change Event `source` and `confirmedBy` are loose text | `source` is a slug, `confirmedBy` is a source reference | Checkable |
| Change Event `affects` and others are free ids | Written `type/id` | One reference style everywhere |
| Content model `sources` list in each item: `{id, url, retrieved, supports}` | Facts and Knowledge use the source reference of section 5 | Adds the pin, path and change note the licence needs. The content model's per item list for Guides and Rooms is untouched. Aligning them is for the Guide and Checklist schema issue (#32) |
| Content model trust record `level` 1 to 3 | Label names (`checked-against-docs`, `tested-in-tenant`, `community`) plus `unverified` | Readable in a file. Same meaning |
| Content model `source` record with `contentHash` | Not copied. A pin is a repo at a commit, a Fact has an optional `sourceHash` | Learn pages are lookup only (working rule), repos are what we pin. A source registry for web pages is issue #21 |

## 11. Not yet known

- Real commit ids, the real paths of the files our first facts come from, and the licence files. Needs spike S10 and a session that can read the MicrosoftDocs repos.
- Whether `data` shapes for `role`, `kql-table` and `setting` are enough as free objects.
- How many Facts the first slice produces. If it is in the tens of thousands, one file per record may be too many files for git and a packed form (one file per source file) may be better. Assumption: one file per record is fine for the first slice. Revisit after the first bulk run.
- How the private mirror is stored and how large it is.
