# Knowledge base and tools: options to discuss

Written 3 Dec 2026 after the owner asked how to structure and source the tools, and whether to build the knowledge base first. He wants to spar before building. So this is a set of options with a recommendation each, not a plan. Nothing here builds anything. It extends `docs/design/fundamentals-map.md`, `docs/design/room-method.md` and the content model (`docs/design/content-model.md`).

Update, merged since: the record format is decided (`docs/design/kb-record-format.md`, decision 0005), the clone test results are in `docs/research/s1-clone-test.md` (spike S1 done: Entra docs and Graph metadata clone, Intune and Defender docs repos do not, in sessions or in Actions), and the fast lane sources are in `docs/research/news-sources.md`. Where this page's older text says otherwise, those win.

Labels: **Verified** (read from the named page in this research on 3 Dec 2026), **Assumption** (we believe it, not verified), **Not yet known** (needs an answer or a trial). Licence names below come from repo pages and READMEs. The licence files themselves were not always read, and this is not legal advice.

## 1. The owner's point, in my words, and my answer

The owner said the tools, rooms and guides are small products of the project, and the project itself is knowing Microsoft well enough to build them. And if we have to gather that information anyway, we might as well gather it once and properly.

I think that is right, with one caution. A knowledge base is the right foundation, because every product (room, guide, tool, checklist, recipe) needs the same facts: which command does what, which error means what, which role can do which thing, where the setting lives. Today each item would research its own facts, and facts would drift between items. But "build the whole knowledge base first" is a trap, because Microsoft is too large and moves too fast. So the question is not whether, but how big a slice first and how it grows. That is section 6.

## 2. What the knowledge base is (a shape, not a database yet)

Four layers. Facts only move up, and only with a link to where they came from.

| Layer | What it holds | Who writes it | Example |
| --- | --- | --- | --- |
| 0. Raw sources | Pinned copies or references: a repo at a commit, a page with retrieval date | A script | `MicrosoftDocs/office-docs-powershell` at commit X |
| 1. Extracted facts | Structured records pulled by script from layer 0, with source and date. No opinion | A script, reviewed | Command `New-InboxRule`, its parameters and types. Graph endpoint `GET /users/{id}/memberOf` and its permissions. Error code `AADSTS50076` and its meaning |
| 2. Curated knowledge | Things that need human or agent judgment: gotchas, "when it is wrong", portal paths, why a setting matters, how things connect | Researcher agent plus audit, or the owner | "This command needs the role X even though the docs say Y" with a test record |
| 3. Products | Rooms, guides, recipes, checklists, tools, explainers | Authors | A guide that cites layer 1 and layer 2 records |

Rule: a product may state a technical fact only if a layer 1 or layer 2 record backs it. The fact sheet and claim ledger in the room method are this rule applied to one item. The knowledge base is what they point at.

Entity types the layers would hold (a first guess, to be cut down by the spikes in section 8):

| Entity | Layer | Machine readable source? |
| --- | --- | --- |
| Command or cmdlet (PowerShell, Azure CLI, Graph SDK) with parameters, examples | 1 | Yes, mostly (section 4) |
| Graph and Azure REST operation, with permissions | 1 | Yes (OpenAPI) |
| Error and status code (AADSTS, SMTP, HTTP, Defender) | 1 | Partly. Tables in docs pages |
| Role and permission | 1 | Partly. Docs tables, some API |
| Exam, certification, Learn module | 1 | Yes (Learn catalog API) |
| Retirement and change | 1 or 2 | Not yet known (feeds unverified) |
| Portal location (where a setting lives, click path) | 2 | No official structured source known (Assumption) |
| Behaviour, gotcha, precedence, limits | 2 | Prose only |
| Licence and feature availability | 2 | Prose and tables |
| KQL table and column schema (Defender) | 1 | Docs tables. Not yet checked |

The hard part is the last half of that table. Commands and APIs are structured. Portals, behaviours and gotchas are prose and screenshots, and that is exactly what makes guides, rooms and baselines valuable. Layer 2 is where most of the human and tenant effort goes.

## 3. Sourcing: what is machine readable, with licences

All of this was read on 3 Dec 2026 by fetching the named pages. "Not verified" means we could not read it.

| Source | What it gives | Licence (as shown) | Status |
| --- | --- | --- | --- |
| `MicrosoftDocs/microsoft-365-docs` | Source markdown for Microsoft 365 docs (admin, security, compliance, Copilot and more under `microsoft-365/`) | Docs CC-BY-4.0, code MIT. LICENSE-CODE read; LICENSE file not readable | Verified from README and sidebar. Folders inside `microsoft-365/` not opened, so whether Defender and Purview content is all there is not verified |
| `MicrosoftDocs/office-docs-powershell` | Cmdlet reference articles in a strict schema (platyPS), also used as `Get-Help` | CC-BY-4.0 docs, MIT code | README read. Whether the Exchange Online and Security and Compliance cmdlets are in it, and the folder layout, is not verified |
| `microsoftgraph/msgraph-metadata` | Captured Graph metadata and OpenAPI descriptions, folders `openapi`, `schemas`, `clean_v10_metadata`, `clean_beta_metadata` | MIT (label) | Folder names seen, contents not opened, commit dates not seen |
| `Azure/azure-rest-api-specs` | Canonical Azure REST specs (OpenAPI and TypeSpec) | MIT (LICENSE read) | Verified |
| `Azure/azure-cli` | The `az` tool source | MIT (label) | Licence file not read. How help text is generated, and whether a command tree can be exported, is not verified |
| `Azure/azure-powershell` | The Az modules source and generated cmdlets | Apache-2.0 (LICENSE.txt read, with third party notices) | Verified. How cmdlet help is generated is not verified |
| Microsoft Learn Catalog API (`learn.microsoft.com/api/catalog/`) | Modules, units, learning paths, certifications, exams, courses, roles, products. Exams carry a skills list and a PDF link to the skills measured | Terms not stated on the reference page | Endpoint and entity types read from the docs page. Whether it needs authentication is not confirmed. Never called live |
| Learn site content (rendered) | The published pages | Site Terms of Use: "personal and non-commercial use", no copying or derivative works without written consent, unless a document says otherwise | Terms read verbatim. See the caution below |
| Change feeds (Graph changelog, 365 roadmap, Azure updates, Message center) | What changed and when | Not verified | The developer changelog page loads its entries with scripts and showed no feed link. Roadmap article body unreadable. **No feed was confirmed.** |
| Entra, Azure, Defender and Purview docs repos, Graph PowerShell SDK repo, Exchange docs | Likely similar docs repos under `MicrosoftDocs` | Likely CC-BY and MIT like the two verified | **Not checked.** Assumption |

Three cautions, all for discussion:

1. **The two Microsoft licences disagree on their face.** The docs repos say CC-BY-4.0 (reuse with attribution, including commercially). The Learn site terms say personal and non-commercial, no derivatives, unless a document carries its own licence. We do not know how Microsoft reconciles these. The usual reading (Assumption, not legal advice) is that the repository licence governs the files in the repository. Either way, our rule stands: we link to Learn, extract facts and our own structure, and write our own text. We do not copy paragraphs. CC-BY would allow more, but attribution rules and the "personal use" wording are a reason not to lean on it. Needs a decision only before any public launch. The owner's own reading (3 Dec): the docs and API descriptions are openly licensed, but the Learn site itself is not. That is the stricter reading, and it is now our working rule: repo files under their stated licences are source material, rendered Learn pages and anything fetched from them are for lookup and verification only.
2. **Trademarks are excluded** from every licence we read. The licences do not grant rights to Microsoft names or logos. This sits with the legal area in the fundamentals map (D2).
3. **Access, not just licence.** Pages on github.com under `/tree/` were blocked to our fetch tool by the site's robots rules. That says nothing against using git itself. Not yet known: whether the cloud work sessions are allowed to clone these public repos (the session's GitHub scope covers only our two repos, and outbound network may be limited). First spike (section 8).

### 3.1 The Microsoft Learn MCP connector (added 3 Dec, from the owner)

The owner remembered a connection to Microsoft Learn through MCP (a standard way to give an AI tool access to a service). It is reported as connected on his account, with no sign in needed, offering three tools: `microsoft_docs_search`, `microsoft_docs_fetch` and `microsoft_code_sample_search`. Status: **reported to us, not verified by me.** This session's tool list did not include it, so I have not called it. Not yet known: how complete its results are, whether it covers the portal and PowerShell pages we need, its rate limits, and what terms govern its output.

Where it fits in the sourcing plan:

| Use | Role | Why |
| --- | --- | --- |
| Look up a fact while writing | Spot check lookup for the researcher role (clarified 3 Dec: not the way to build the knowledge base) | Faster and more precise than fetching pages by hand, and returns official Learn content |
| Verify a claim during audit | Spot check verification for the auditor | An independent check against the live official text, with the page link as the source record |
| Code samples | Find official examples for commands and API calls | `microsoft_code_sample_search` is built for this. Samples may carry the code licence (MIT in the repos we read), Not yet known for the connector |
| Bulk ingestion | Not the tool | A lookup connector is for questions one at a time. Bulk layer 1 comes from the openly licensed repos |

Rule for its output, which comes from Learn's terms and the owner's reading: use it to look up and verify, then write in our own words and link to the page. Do not store fetched Learn text in the knowledge base. Store the extracted fact, the page URL, the retrieval date and which tool returned it. This is the same source record we use everywhere.

Two things to test as a spike (S9): ask it twenty known questions about the endpoint management slice and compare against the Learn pages by hand, to see accuracy and gaps; and check whether the connector works for the scheduled and unattended runs we want later, or only in interactive sessions (Not yet known).

### 3.2 Clarification from the owner, 3 Dec: a full private copy of Learn as our own base

The owner clarified that the connector is only good for specific questions, and that is not what he is after. His goal is a private copy of everything in Microsoft Learn as our own database, which we then extend and improve (better explanations, better optimised results, fresher than Learn). He said this is a clarification, not a new direction.

Here is how that fits, and where I push back.

**The bulk path is the MicrosoftDocs GitHub repos, not the Learn website and not the connector.** The two docs repos we read are CC-BY-4.0, which allows copying and building on them with attribution (Assumption from the README wording, and general knowledge of that licence: credit the source, link the licence, say what we changed. The licence text itself was not read). A private mirror of those repos for our own use fits that licence. The rendered Learn site and the connector's output are different: Learn's terms are personal and non-commercial, so they stay for spot checks only. So the plan is "mirror the repos, build on them", not "scrape Learn".

**What we do not yet know is how much of Learn the repos cover.** Learn has several kinds of content, and they live in different places:

| Kind of Learn content | Where its source probably lives | Status |
| --- | --- | --- |
| Product documentation (Microsoft 365, Azure, Entra, Intune, Defender, Purview) | Several repos under `MicrosoftDocs` | Only `microsoft-365-docs` and `office-docs-powershell` were read. Entra, Intune, Azure, Defender repos not checked. Assumption |
| PowerShell and CLI reference | Partly docs repos, partly generated from tool source (the Azure CLI and Az PowerShell repos) | Not verified how the generated parts reach Learn |
| API reference (Graph, Azure REST) | Generated from OpenAPI specs, which are MIT licensed repos | Plausible, not verified |
| Training modules, learning paths, exam skill pages | Probably in separate Learn repos, and the catalog API for metadata | Not checked |
| Anything private or generated at publish time | Not in a public repo | Not yet known how much. This is the real gap |

So the first job is to measure, not to assume "everything". That is spike S10.

**Pushback, so the owner can decide with eyes open.**

1. *A copy of Learn is only as fresh as Learn.* The owner said Learn is not always up to date. The repos are where Learn comes from, so a mirror inherits the same gaps. Our edge is not the copy. It is the layer 2 work on top: verified, tested, corrected, better explained. A mirror gives us a complete layer 0 and a good layer 1. Freshness comes from tenant tests, change feeds and our own re-checks (see the staying current doc).
2. *Everything is a very large number, and "better explanations of everything" is open ended.* Raw text for all of Learn is cheap to hold. Improving and verifying it is where all the effort goes, and it is bounded only by the slices we choose. I would mirror broadly and improve narrowly, slice by slice. That is option C in section 6, now with a bigger layer 0.
3. *Attribution is a real obligation.* Under CC-BY every record derived from a docs file must carry its source, link and a note that we changed it. That is the source record we already planned. It must also show on anything we later publish. It cannot be dropped for a nicer look.
4. *"Better results" means our own search and structure over the mirror.* The main added value is a better index, cross links, entity records (layer 1) and corrections (layer 2), not a rewritten copy of every page.
5. *Storage and the earlier "never store raw sources" rule.* I wrote that raw sources would never be stored, to keep this repo light. That rule changes. Revised proposal: raw mirrors live outside this repo in private storage (not committed here), pinned by commit, with the derived records and the attribution in this repo. Where the private storage lives is open: a private GitHub repo or repos, a self-hosted machine, or cloud storage. Not yet known: total size. Needs a spike.

What stays the same: we do not copy rendered Learn pages, we do not use the connector for bulk, and what we publish later is written in our own words with attribution where we derived from a CC-BY source. Whether CC-BY also allows publishing a modified copy is a separate question for launch, not now. It would, with attribution, but that is not legal advice.

Why git clones matter more than web pages: a clone is bulk, exact, versioned and diffable. A commit hash plus a retrieval date is the best possible source record, and `git diff` between two pins is a free change feed for those repos.

## 4. How each kind of fact would be sourced and verified

| What we need | Best source | How we get it | How we verify it | Gap |
| --- | --- | --- | --- | --- |
| Portal click paths | Learn prose, our own tenant | Researcher reads docs, a tester follows in a tenant | Only a tenant run counts (Level 2). Screenshots date it | No structured source. Portal UI changes often. This is the weakest area and the one most tied to the demo tenant |
| Exchange Online PowerShell | `office-docs-powershell` (if it holds it), module help | Parse the markdown into command records | Compare against `Get-Help` from the installed module in CI. Run read only commands in a lab tenant | Not verified that Exchange cmdlets live there. Not yet known whether `Get-Help` works for Exchange cmdlets without connecting, because the module loads cmdlets remotely |
| Microsoft Graph (REST and PowerShell SDK) | `msgraph-metadata` OpenAPI, Learn reference pages for permissions | Parse OpenAPI into endpoint records | Cross check permissions against Learn pages. Call read only endpoints in a lab tenant | OpenAPI contents unread. Permission tables may need the docs |
| Azure CLI (bash) | The `az` tool itself and its source | Install in CI, walk the command tree and dump help to JSON | Compare with Learn reference. Run read only commands in a lab subscription | Not yet known whether a clean export exists (assumed walkable by running `az` with help flags). Needs a spike |
| Az PowerShell | `azure-powershell` source and `Get-Help` | Import the module in CI, dump help | As above | Not verified how help is generated |
| Azure REST | `azure-rest-api-specs` | Parse specs | Compare with CLI and Learn | Very large. Scope to the services we cover |
| Error codes (AADSTS and others) | Learn error reference pages, sign-in log reference | Extract tables from the docs repo into code records | Spot check against real sign-in logs in a lab tenant | Not checked which page and which repo |
| Defender KQL tables | Learn advanced hunting schema pages | Extract table and column lists | Run a sample query in a lab tenant (needs licences) | Not checked |
| Exams and Learn paths | Catalog API | Call the API, store records | Compare with the live site on a sample | Auth and terms not confirmed |
| Retirements and changes | Change feeds, release notes | Unknown | Dated, source linked, human confirmed | No feed verified. Trial #36 and #21 |
| Behaviour and gotchas | Tech Community, blogs, the owner, forums (leads only) | Curated notes | Tenant test or Tier 1 docs, or labelled community | Human time |

The pattern: layer 1 can be mostly automated and re-run. Layer 2 needs agents, audit and a tenant. We should expect effort to be at least five times higher per fact in layer 2 than in layer 1, though that is a guess and the spikes will show a real ratio.

## 5. Tools: how to structure, build, verify, find ideas

Status 3 Dec 2026: Tools are backlogged behind the knowledge base. This section stays as ready reference, not scheduled work.

### 5.1 What a tool is here

A tool is a small browser program that helps an admin do a job faster: decode a token, look up an error, analyse a mail header, check mail DNS records, build a policy. The reference site lists many (57 by its own count, from the research notes). We borrow the idea of the category, not names, wording, layouts or exact tool list.

Four families, which matter because they carry different risk and need different checks:

| Family | Example | Needs network? | Needs the knowledge base? | Risk |
| --- | --- | --- | --- | --- |
| Look up | Error code lookup, role finder, retirement timeline, exam skills map | No (data shipped with the site) | Yes, directly. These are views of layer 1 | Low. Wrong data is the risk |
| Analyse input | Token decoder, header analyser, SPF or DMARC record reader, KQL linter | No. Runs in the browser, input never leaves | Some (error codes, rules) | Medium. Users paste sensitive text. It must never be sent anywhere |
| Generate | Conditional Access JSON builder, PowerShell command builder, Bicep snippet generator, KQL builder | No | Yes (parameters, valid values) | Medium to high. A wrong generated command can do damage |
| Check live state | Public DNS check, tenant check by sign in | Yes | Some | Public DNS: low. Anything that signs in to a tenant: highest. Never in the first batches |

Tier rule (proposal): Tier A tools (look up, analyse, generate) run fully offline in the browser and a test proves they make no network request. Tier B tools may query public data (DNS over HTTPS). Tier C tools that sign in to a tenant are ask first, individually, and not planned until much later.

### 5.2 Structure

- A new content type, `Tool`, with a spec file (purpose, family, tier, inputs, outputs, data it depends on, tests it must pass, risks, and the same common core and trust fields as other items). The content model already has it parked. Promoting it is a tell-after change.
- Code in its own folder per tool (`tools/<id>/`) with the spec, source, tests and sample inputs. No build step needed for early tools (same style as the room engine).
- Data dependencies are explicit: a tool names the knowledge base datasets it reads, and the page shows the dataset version and retrieval date ("error data as of 3 Dec 2026"). That also solves staleness: refreshing the dataset refreshes the tool.
- Shared pieces (input box, copy button, privacy notice, error display) are built once as components. This is where the design system pays off.

### 5.3 Verification (tools are code, so they get code tests plus fact checks)

1. **Golden tests.** Known inputs with known correct outputs, taken from standards and from sanitised real samples. For example, token decoding against the JWT standard's test vectors (RFC 7519 has examples, Assumption: verify the vectors), SPF parsing against the SPF standard's rules (RFC 7208; whether a public test suite exists is not verified), DMARC against RFC 7489.
2. **Property and abuse tests.** Malformed input, huge input, input that looks like script. Output must be safe and the tool must not freeze. All output goes through text rendering, as the room engine already does.
3. **Privacy test.** A browser test loads the tool, pastes input, and asserts no network request was made (Tier A). This is a test, not a promise.
4. **Data check.** If the tool reads layer 1 data, the dataset passes its own checks (schema, source link, dates, counts).
5. **Independent audit.** A different session reviews the logic against the standard or the docs, and tries to break it. Same severity scale as other audits.
6. **Accessibility and mobile.** Same scan as rooms, plus keyboard use.
7. **Tenant check, for generators.** A generated command or policy is run in a lab tenant at least once before the tool is labelled "tested". Until then it is labelled "checked against docs".

### 5.4 Where ideas come from

Original, so not from the reference tool list. Candidates, ranked by evidence:

1. The owner's daily pain: tasks he repeats at work that a small page would speed up. Same story intake as for rooms.
2. The knowledge base itself: every layer 1 dataset suggests a lookup tool, so tool ideas arrive for free as data lands.
3. Tier 3 threads: questions admins keep asking, curated by a human.
4. Learn tasks and exam skills: tasks that a candidate has to learn by heart.
5. The reference site for the category list only, as a check for "have we missed a whole family". Written down in the research notes already.

Scoring for what to build first: how often admins need it, how well it can be verified, how little it needs from layer 2, how safe it is (Tier A first). A first tool should be small, safe and a test of the knowledge base: **error code lookup** (pure layer 1 data, proves the pipeline end to end). A second, **token decoder** (no data, pure code, proves the privacy test and the tool template).

### 5.5 What to decide for tools (for discussion)

- Do tools become a first class content type now, or after the knowledge base spikes? Recommendation: after the spikes, because tools mostly sit on top of layer 1.
- Is there a hard line against tools that sign in to tenants? Recommendation: yes for now.

## 6. Build the knowledge base first, or as we go

### The options

| Option | In plain words | Good | Cost and risk |
| --- | --- | --- | --- |
| A. Build it all first | Spend the coming weeks collecting every source into the knowledge base, then build products | One consistent base, nothing researched twice | No product for a long time. The scope is unbounded, so there is no finish line. Facts age while we build. We would build parts nobody uses. No feedback from real use |
| B. Pure as we go | Each item researches its own facts, nothing shared | Always demand driven. Fast to start | Same fact researched five times and written five ways. Drift between items. No way to re-check everything when Microsoft changes. A fix to one fact does not reach the others |
| C. Thin foundation, then slices | Build the structure and the cheap automated layer 1 for a few sources first (days, not weeks). Then grow layer 2 only where a product needs it, with a rule that every product fact goes through the knowledge base | Reuse and consistency without a never ending upfront job. Every addition is used at once. Progress is visible and measurable against a coverage map | Needs discipline: the rule must be enforced by checks. The first slice must be chosen well |

### Recommendation: C

Reasons, each a named fact:

1. Several large sources are structured and openly licensed (verified for Graph metadata, Azure REST specs, Azure PowerShell and two docs repos). Pulling these into layer 1 is cheap per fact and re-runnable. That is the part where "build first" pays off.
2. The valuable and expensive part (portals, gotchas, baselines) is prose and needs a tenant we do not have yet. It cannot be built first, and building it in advance would mean writing facts nobody can test.
3. We already have the first consumers: five rooms to audit, three pilot guides, baselines, and a first tool. They tell us which facts matter.
4. The operating model's lesson from an earlier project: machinery grows in response to failures, not in advance.

### What "thin foundation" contains (about the first few days of work, and a guess)

1. Schemas for layer 1 and layer 2 records, and the source record with commit and date pins.
2. An ingestion script for two or three sources, chosen by the spikes (likely Graph OpenAPI, Azure CLI help dump, one docs repo for error codes).
3. A check that every layer 2 record has a source, and that every product fact in a ledger points to a record.
4. A coverage report: records by entity type and service, against the objective count (#35).

### Slices to start with (revised 3 Dec)

**Update, later on 3 Dec:** the reasons below for endpoint first have weakened. The owner cannot be assumed to verify endpoint details, the Intune and Defender docs repos could not be cloned (issues #67 and #68), and the Entra docs repo and Graph metadata repo can. The current recommendation is a first slice on device compliance and Conditional Access, with broad endpoint management second. See `fundamentals-map.md`, Revision 3. The text below is kept for the record.

Take one area at a time through the whole pipeline. Revised after the owner said he is strong in endpoint management and weak in Azure, and that Play and Tools come after the base:

1. **Endpoint management** (superseded as first slice by decision 0006, now slice 2; Intune enrolment and Autopilot, device compliance, Defender for Endpoint onboarding and isolation). Layer 1: Graph device management endpoints and permissions, Intune and Defender cmdlets, relevant error codes. Layer 2: portal paths, gotchas, what really happens at enrolment. Why first: the owner can look at layer 2 records and say "that is wrong", the thing an agent cannot supply. Products later: a baseline checklist, a guide, and rooms and tools from the backlog.
2. **Identity second** (Entra sign in, error codes, Conditional Access). Needed by slice 1 (compliance feeds Conditional Access) and by everything after. The owner is less able to vouch here, so Learn lookups and tenant tests carry more weight, and trust labels are stricter.

My original suggestion (Conditional Access plus Exchange mail authentication) is dropped, because it did not use the one real expert we have. If the owner wants the project to teach him Azure, an Azure slice is a fair choice, with the stricter labels.

### Where the knowledge base lives (sub-question)

| Option | Good | Cost |
| --- | --- | --- |
| In this repo as plain files | One place, reviewed in PRs, agents read it easily | Size. Not yet known. Raw docs repos are huge (the Microsoft 365 docs repo shows about 175,000 commits). Revised 3 Dec: derived records and attribution here, raw mirrors in private storage outside this repo (section 3.2) |
| A second repo for data | Keeps this repo light | One more repo, cross repo access limits on the sessions |
| Generated in CI on demand, not stored | Smallest | Slow, fragile, and layer 2 cannot be generated |

Recommendation: derived records in this repo as files (layer 1 as generated YAML or JSON with a header naming the pin, layer 2 as hand edited files), and raw mirrors of the openly licensed repos kept in private storage outside this repo (revised 3 Dec after the owner wanted a full private copy of Learn knowledge). Where that storage lives and how big it is are Not yet known, spike S10 measures it.

## 7. Where this fits in the fundamentals sequence

It becomes a new slot between the method (slots 1 and 2) and the schemas (slot 3) in `fundamentals-map.md`: **slot 2.5, knowledge base spikes**. The other slots keep their order. Content before this is limited to the pilot room audit, which does not need the base.

Issues that already exist and relate: #20 coverage map, #21 source registry and ingestion, #22 browser tools, #35 objective count, #36 Learn change detection. They should be re-read in this light.

## 8. Spikes (small trials that produce numbers for our discussion)

Each spike is time boxed to a few hours of agent work and ends with a short result page: what worked, size, accuracy on a sample, surprises. None is built to keep.

| # | Spike | Question it answers |
| --- | --- | --- |
| S1 | Can a cloud session clone a public repo (for example the Graph metadata repo) and read it | Is bulk sourcing possible from here at all. Depends on network rules |
| S2 | Parse Graph OpenAPI for endpoints and required permissions on 20 sample endpoints, compare against the Learn pages | How accurate and complete is layer 1 for Graph |
| S3 | Install Azure CLI and Az PowerShell in a clean environment, dump the command tree to JSON | Is a clean export possible without a tenant, and how big is it |
| S4 | Open the Exchange cmdlet markdown (if present) and test whether `Get-Help` works offline | Where are Exchange facts, how reliable is it |
| S5 | Call the Learn Catalog API for exams and certifications, store 5 exams | Does it work, does it need a key, what do exam objectives look like |
| S6 | Extract the AADSTS and sign in error tables from the docs, sample 30 against the live pages | Can an error lookup tool be built from docs, how much cleanup |
| S7 | Take 10 portal tasks from a Learn page and try to extract click paths automatically | How far machine extraction goes for portal paths (Assumption: not far) |
| S8 | Find change feeds: check the Graph changelog, roadmap and Azure updates pages for real feed URLs | Is automatic change detection possible, and on what source |
| S9 | Test the Learn MCP connector (section 3.1) with twenty known endpoint management questions, and check whether it works unattended | How accurate and complete is the spot check lookup tool |
| S10 | Measure coverage of Learn by public repos: list the MicrosoftDocs repos for the products we care about, take 50 random Learn pages across product docs, PowerShell and CLI reference, API reference and training modules, and for each find whether its source is in a public repo and under which licence. Also measure total clone size | What share of Learn can be mirrored under open licences, what is private only, how big the mirror is, and where it can live |

S1 comes first because it decides how the others work. If S1 fails, ingestion would need a different route (for example a GitHub Action that clones and extracts, or a connected folder on the owner's computer).

## 9. What I would like to discuss with the owner

Status 3 Dec: the owner agreed the knowledge base is the product and that Play and Tools go to the backlog. Still open, for the sparring:

1. **Build order.** Option C (thin foundation, then slices), or something else? My reason in section 6.
2. **The slices.** Settled: device compliance plus Conditional Access first, broad endpoint management second (decision 0006). Older text in this page that says endpoint management first is superseded.
3. **Tools** are backlogged. When they start: error lookup and token decoder first, no tenant sign in tools at first.
4. **Scope.** Microsoft only to begin with, no other cloud or vendor. Agreed? (Assumption: the vision message says "everything Microsoft".)
5. **Licence caution.** We extract facts and structure and write our own words. Does he want a stricter rule, like no quoting at all, or is quoting short phrases with a link fine?
6. **His time.** Fifteen minutes per slice to tell us where the real pain is, and a read of the first layer 2 records, since he is the only expert in the project.

## 10. Known unknowns (this document)

- Whether sessions can clone public repos, and whether feeds exist (S1, S8).
- The contents of the Graph OpenAPI folders, the Exchange cmdlet location, and the licence files of several repos (only names read).
- Whether the Learn Catalog API needs a key and what its terms say.
- How the two Microsoft licences (repo CC-BY, site terms) fit together, and what we may quote.
- Size of the knowledge base once extracted.
- The ratio of human and agent effort between layer 1 and layer 2 (a guess here).
- Whether the demo tenant arrives in time for layer 2 testing.
