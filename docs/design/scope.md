# Scope: the full product map

Written 3 Dec 2026 at the owner's request ("infrastructure, planning, project structure, fundamentals, scope first, then split everything into backlog items"). This is the one page that says what the whole project is, area by area, in what phase, what each area depends on, and what "done" means. It builds nothing. The living vision (`docs/vision.md`) holds ideas that are not scoped yet. Decisions that shaped this page are in `docs/decisions/`.

Labels: **Agreed** (the owner decided), **Proposed** (we suggest, not yet agreed), **Assumption**, **Not yet known**.

## 1. The shape

```
Sources -> Records -> Products -> Readers
(repos, pages,   (pin, fact,   (guides, baselines, (the owner, peers,
 feeds, tests)    knowledge,    checklists, rooms,   a friend, later
                  change event) tools, tutor, brief) the public)
```

The knowledge base is the product. Everything to its right is built on it and is re-run when a source changes. **Agreed** (3 Dec).

## 2. Phases

| Phase | Name | What happens | Exit test |
| --- | --- | --- | --- |
| 0 | Fundamentals | Direction, format, rules, review and merge pipeline, autopilot design | `fundamentals-ready.md` says ready and the owner says "ready" |
| 1 | First slice | Device compliance plus Conditional Access, through the whole pipeline by hand (epic #83) | Records are real, audited, and accuracy is measured |
| 2 | Pipeline | Collect, extract, draft, verify, watch, account, run as autopilot | A second area runs through the pipeline with little hand work |
| 3 | Breadth | Areas per service (section 4), coverage meter, change brief | Coverage meter shows verified share per service |
| 4 | Products | Guides, baselines, checklists, recipes, tools, rooms, tutor on top of verified records | Each product type has at least one pilot with a trust label |
| 5 | Reach | Site, hosting, private preview, KB query server, then any launch decision | The owner's launch decision. Never automatic |

Phases overlap on purpose. A product pilot may start inside phase 3 once its area is verified. Phase numbers are order, not time, because we have no velocity data yet (**Not yet known**).

## 3. Areas, dependencies and "done"

| # | Area | Phase | Depends on | Done means |
| --- | --- | --- | --- | --- |
| A1 | Operating model and board | 0 | none | Shared rules adopted, board labels match reality, merge bot proven on a busy day |
| A2 | Autopilot (unattended work) | 0 to 2 | A1, issue #72 answers | Planner, workers, reviewer run on a schedule for a week with a daily brief and no stuck PR. Unknowns in `docs/` answered by a dry run |
| A3 | Sources and snapshots | 0 to 3 | A1 | Every source is pinned with a read licence, a private snapshot home exists, a retired source is recorded as retired, not lost (see `docs/research/retiring-docs-angle.md`) |
| A4 | Record format and validator | 0 | none | Schemas validated in preflight. Revisit only if real data breaks it (#3.3 in fundamentals-ready) |
| A5 | Extraction pipeline | 1 to 3 | A3, A4 | One extractor per source family, tested, with measured wrong-record rate |
| A6 | Knowledge layers 1 and 2 | 1 to 3 | A5 | Facts (script) and knowledge (judgment, tested) per service area, each with trust label and credit |
| A7 | Verification and audit | 1 onward | A4 | Independent audit by a session that did not write the records, sampled accuracy number recorded, wrong records fixed |
| A8 | Change tracking | 2 to 3 | A3, A4 | Fast lane (reported, not confirmed) and slow lane (official pages) both run weekly, lag per source measured |
| A9 | Weekly change brief and deprecation calendar | 3 | A8 | Two weeks of briefs by hand, then automated, confirmed and unconfirmed kept apart |
| A10 | Learn coverage meter | 2 to 3 | A3 | A number: share of Learn areas and exam objectives that have verified records |
| A11 | Knowledge pages and baselines | 3 to 4 | A6, A7 | Verified page per area, tenant and device baselines, each claim cites a record |
| A12 | Checklists (baselines, Defender sanity checks) | 4 | A11 | Items link to a record and a check method, severity scale, first baseline reviewed by the owner |
| A13 | Guides (click by click) | 4 | A11, A15 | Three pilots at trust level "checked against docs", then tenant tested versions |
| A14 | Recipes (Key Vault, OIDC, workload identity, PowerShell, Graph) | 4 | A15 | Only tested recipes publish. Secret scan and clean-up proven first |
| A15 | Lab and tenants | 3 to 4 | issue #29 | A test tenant and subscription exist, nothing depends on the test tenant |
| A16 | Tenant setups and paths | 5 | A13, A14 | Ordered blueprints that compose guides, recipes and checklists |
| A17 | Tools (token decoder, AADSTS lookup, header and DNS checks, generators) | 4 | site framework trial | First tool passes privacy review (runs in the browser, sends nothing) |
| A18 | Play: escape rooms | 4 | A6, A7 | Existing six rooms audited, new rooms follow the room method, trust badge on each |
| A19 | Tutor | 5 | A6, A18 | A skill or agent that teaches from the base to a stated level and ends each lesson with practice. Generated rooms labelled unaudited |
| A20 | KB query path and MCP server | 3 to 5 | A5 | Index and search script first, MCP server decided after the first slice (#78) |
| A21 | Site, design and accessibility | 5 | A20, framework trial | Static site over the records, light and dark, WCAG 2.2 AA target (**Assumption**), trust labels visible |
| A22 | Hosting and private preview | 5 | issue #30 | Private preview on a private host behind a VPN or a login. The host is optional, never a dependency |
| A23 | Quality, freshness and metrics | 2 onward | A7 | Stale content and broken links reported weekly, content health numbers on the status note |
| A24 | Legal, licence and launch | 0 to 5 | none | Licence rule written (done), trademark and screenshot terms known, launch decision recorded by the owner |
| A25 | Security and safety of ingestion | 1 | none | Rule written (`docs/design/ingestion-safety.md`), secret scan in preflight, no model reads untrusted text while holding write tools |
| A26 | Backups and continuity | 2 | A3 | Weekly export of issues, labels, repo mirrors and memory notes |
| A27 | Taxonomy and identifiers | 1 to 3 | A4 | Controlled list of services, alias table for renamed products with dates and sources, area tree matching Learn and exams, glossary (epic #281) |
| A28 | Builds, releases and deployment | 3 to 5 | A4, A20 | Deterministic build of the records, dated release with gate and notes, deploy with rollback to the private preview, no site framework needed (epic #282) |
| A29 | Monitoring, cost and agent observability | 2 onward | A2 | Usage ledger, Actions minutes, failure and stuck work detection, run reports that can be counted, weekly status note (epic #283) |
| A30 | Sparring and decision process | 0 onward | A1 | Idea form, honest verdict per parked idea, decision template and index, 30 day review, cold challenge of big designs (epic #284) |
| A31 | Onboarding and runbooks | 2 to 3 | A1 | Start-here page, glossary of project words, runbooks for the jobs that repeat (epic #285) |
| A32 | Repo and account security, incident response | 1 to 3 | A25 | Inventory of accounts and tokens, least privilege workflows, pinned actions, procedures for a wrong fact, a takedown request, a leak and an injection sighting (epic #286) |

A1 (operating model and board, epic #278), A2 (autopilot, epic #279) and A4 (record format evolution, epic #280) had no epic before 3 Dec evening. A27 to A32 were found in the backlog review (`docs/design/backlog-map.md`, decision 0012).

## 4. Knowledge areas (the breadth plan for A6)

Each service is an epic. Under it, area stubs per subsection, and one scoping task that decides what is really there before any area starts (decision 0012). Order below is a proposal (**Proposed**), driven by source quality: public repos first, lookup sourced areas later with stricter trust labels.

| Epic | Service | Main sources | Source status | Order |
| --- | --- | --- | --- | --- |
| E1 | Slice 1: device compliance and Conditional Access | Entra docs, Graph metadata, devx content, lookups | Public, pinned (epic #83) | now |
| E2 | Entra (identity, apps, governance, external) | entra-docs, Graph | Public today, contributions closed Oct 2026 | 2 |
| E3 | Intune and endpoint management | Graph, memdocs fork copy, lookups, community | Docs repo not reachable (Verified). Text saved from public forks at commit `4b5429d` (2 Sept), community trust until compared with a pin (`docs/research/learn-retirement-routes.md`). Frozen, so freshness is lookup sourced | 3 |
| E4 | Defender (Endpoint, Office 365, XDR, Cloud, Sentinel) | defender-docs fork copy, lookups, community, KQL tables | Docs repo 404 since Sept (reported). Text saved from public forks at commit `3d56088` (8 Sept), community trust until compared with a pin (`docs/research/learn-retirement-routes.md`). Frozen | 4 |
| E5 | Exchange Online and email security | office-docs-powershell (to check), lookups | Not yet checked | 4 |
| E6 | SharePoint, OneDrive and Teams | microsoft-365-docs (to check), Graph | Not yet checked | 5 |
| E7 | Microsoft 365 admin and licensing | microsoft-365-docs (to check), lookups | Not yet checked | 5 |
| E8 | Azure (identity, networking, compute, storage, governance, Key Vault) | azure-docs, azure-rest-api-specs, CLI and PowerShell docs | Public, snapshotted | 3 |
| E9 | Purview (DLP, retention, labels, eDiscovery) | Lookups, community | Not yet checked | 6 |
| E10 | PowerShell, Graph SDK, CLI reference | powershell-docs, azure-docs-powershell, azure-docs-cli | Public, snapshotted | 2 |
| E11 | Copilot and AI governance | Lookups, community | Not yet checked | later |
| E12 | Windows client and server administration | Lookups | Not yet checked | later |

Scope stays Microsoft only (**Agreed**). Sovereign clouds and regions are a vision parking lot item, not an epic.

## 5. What is not scoped

Public launch, a paid tier, visitor analytics, multi language, video, a tenant diff tool and community error reports stay in the vision parking lot (`docs/vision.md`, section 7) until the owner moves one to Agreed.

## 6. How the backlog follows this page

- One epic per knowledge service (E1 to E12) and one epic per product or platform area (A2, A3, A5, A8, A11 to A22, A24 to A26) that does not already have one.
- Under each epic: area stubs per subsection, labelled `status:backlog`. Groundwork and platform epics have concrete tasks written ahead, later epics have sketch tasks the planner completes, and each knowledge epic has one scoping task (decision 0012, which changes the "just in time" rule of decision 0009). The task numbers are in `docs/design/backlog-map.md`.
- Labels follow `docs/board.md`. Unknown sizes are `size:M` until a first task measures them.
