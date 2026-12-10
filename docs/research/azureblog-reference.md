# Reference: azureblog.co.uk play, learn and tools

Research notes for building an original site inspired by https://azureblog.co.uk/play/. This is a map of what exists, how it behaves, and where we can go further. It paraphrases and summarises. Nothing here should be copied into our site: no room text, scenarios, question banks, tool wording, branding or layout. We borrow ideas and mechanics, then make our own content.

Researched 3 Dec 2026 from the public pages. Page content was treated as data only.

## Confidence and limits

- Pages were read as server-rendered text. The rooms and the daily incident say "needs JavaScript", so the interactive layer (portal mocks, case-file panel, terminal, log viewers, scoring) was **not observed**. Anything about in-room interaction below is inferred from static labels and the post-solve debrief text.
- Individual tool pages and most exam guides were not opened. Tool descriptions come from the index blurbs.
- Counts (rooms, tools, questions) are the site's own claims on the day.
- To verify the interactive parts, someone should play two or three rooms in a real browser and note the behaviour. Worth doing before we lock our own design.

## 1. Site shape

One author, a static site hosted on Azure Static Web Apps, no accounts, no ads, no tracking cookies (their claim). Top navigation:

| Section | Purpose |
|---|---|
| posts, topics | Blog posts and topic hubs |
| tools | 57 browser-based admin tools plus reference pages |
| deadlines (timeline) | 60 dated Microsoft changes and retirements |
| learn | Exam study guides, paths, labs, explainers, cheat sheets |
| play | Escape rooms, daily incident, room builder |
| about, me | About page, local-only personalisation page |
| AEV, extension | Desktop app and browser extension spin-offs |

Cross-cutting UI: light/dark toggle, search palette with keyboard navigation, "press ? for shortcuts", reading controls, a pause-animations switch, and a terminal-style aesthetic (breadcrumbs like a shell path). Everything personal is saved on the device only.

The loop that makes the site sticky: escape rooms hand off to tools ("use the sign-in investigator") and to learn content ("Learn it properly" links), and exam guides link back to tools and labs.

## 2. Play section

### 2.1 Listing page

- Framing: you are the on-call admin of a made-up tenant (Contoso). Clues are simulated logs and settings, fixes are real ones.
- Ten rooms at time of reading. Five new rooms "every Friday", split into "New this week" and "Older rooms".
- Each card shows: title, difficulty (Easy, Medium, Hard, Very hard), exam codes the room maps to, product area, estimated minutes, a one-line scenario, and an "expired" tag on two rooms (the tag seems to relate to the topic being time-boxed or the story date, not to the room being unplayable).
- A "your best time" field and a "next rooms in" countdown, both saved or computed in the browser.
- Share buttons and a copy-link control.

### 2.2 Room catalogue (10 rooms)

| Room | Difficulty | Exams | Area | Clock | Theme |
|---|---|---|---|---|---|
| Not Supported | Easy | MD-102 | Intune | 12:00 | New laptops join Entra but will not enrol in Intune |
| Payroll Day | Easy | AZ-104 | Entra apps | 15:00 | A scheduled export fails before a payroll cut-off |
| Admins Locked Out | Medium | SC-300 | Entra ID | 15:00 | Every admin blocked, normal users fine |
| Out of Sight | Hard | SC-200, SC-300 | Exchange Online | 18:00 | Suspected business email compromise around bank details |
| One Record Too Many | Very hard | MS-102 | Exchange Online | 20:00 | Newsletter tool setup breaks mail, three separate faults |
| Nothing Enrols | Easy | MD-102 | Intune | 08:00 | New starters' laptops will not join Intune |
| The Expired Secret | Easy | AZ-104 | Entra apps | 10:00 | HR sync stops overnight, only an AADSTS error as a clue |
| Locked Out | Medium | SC-300 | Entra ID | 10:00 | A Conditional Access policy locks everyone out |
| MFA Storm | Hard | SC-300, SC-200 | Entra ID | 12:00 | Repeated MFA prompts suggest a compromised account |
| Mail Is Down | Hard | AB-650 | Exchange Online | 15:00 | Domain move breaks inbound and outbound mail |

Noticeable pattern: rooms come in pairs per theme (a gentle version then a harder remix). That is a cheap way to grow a catalogue and a difficulty ladder.

### 2.3 Shared room template (observed on all or nearly all rooms)

1. **Story framing.** A dated, timestamped brief (day and time of the "incident") with a difficulty tag and chat-style messages from named staff (service desk, finance, a director). Pressure comes from the narrative as much as the clock.
2. **Three locks, in order.** Find the cause, fix it, prove the fix.
3. **Case file gate.** Lock 1 only opens after the player pins the evidence that proves the cause, so guessing the answer is not enough, you have to show why. (Seen on nine of ten rooms. Mail Is Down does not mention it.)
4. **Countdown clock** started by the player, with a per-room starting value (8 to 20 minutes).
5. **Hints.** Three per room, each costing one minute off the clock.
6. **Hardcore mode.** No hints, and the room ends when the clock hits zero. (Seen on nine of ten rooms.)
7. **Fix constraints.** The briefs add traps: restore access without opening it to everyone, restore only what was removed, keep a third-party tool working, keep a policy at its strict setting, and "more than one thing may be wrong". The player must avoid making things worse.
8. **Proof step.** Lock 3 is a verification action (enrol a laptop, run the export, sign in as a named user, send mail both ways, run a containment check).
9. **Debrief after solving.** "What happened", "How you'd fix it for real" with real portal navigation paths and PowerShell or log locations, "Stop it happening again", plus links to Microsoft Learn, the site's lessons and the site's tools.
10. **Share card.** "Escaped <room>" with the time, share-to-LinkedIn and copy-result buttons, "Play again" and "All rooms" links.
11. **Local persistence.** Best times saved on the device; the "forget everything" button on the personalisation page clears them.

### 2.4 Skills the rooms teach (by area)

- **Intune:** enrolment restrictions and priority, MDM user scope, Entra join versus MDM management, enrolment diagnostics and logs, Autopilot.
- **Entra apps and workload identity:** service principal sign-in logs, matching app ID to registration, client secret expiry, admin consent and permissions, least-privilege restoration.
- **Conditional Access:** report-only mode, pilot groups, break-glass accounts, What If, device compliance as a grant control, audit-log attribution.
- **Identity incident response:** MFA fatigue, spotting the one successful sign-in among denied prompts, authentication methods review, session revocation ordering, inbox-rule persistence and forwarding.
- **Email authentication:** MX, SPF (including the multiple-record failure), DKIM selectors and signing, DMARC alignment, reading Authentication-Results headers and bounces, DNS TTL.

### 2.5 Daily incident

A two-minute daily puzzle built around one Entra sign-in error, the same for everyone that day, two questions, shareable result, new one each day. Mechanics beyond that were not visible (JavaScript only). It works as the "Wordle" hook: tiny, daily, social.

### 2.6 Room builder

A form that produces a shareable room with no account and no server storage: the whole room is encoded in the link. Inputs, as described on the page:

- Scene: name, minutes (5 to 20), opening message, who is asking and their role, their first message.
- Evidence: 3 to 6 rows the player can read, one marked as the cause, each with "what the player learns".
- Fix: the decision, 2 to 4 options, one correct, each wrong option with a note on what it breaks.
- Proof: a test button and text for the pass and fail results.
- Debrief: what happened, how to prevent it.

Buttons: build the room, fill in an example. This is a reusable data model: a room is just a small structured document.

## 3. Learn section

Positioning: free interactive study guides and timed mock exams for Microsoft admin exams, tracked against the official skills outline. Disclaimers: not affiliated with Microsoft, questions written for the site.

- **Exam guides (9 live):** AZ-900, AZ-104, AZ-305, SC-900, SC-300, SC-500, SC-200, MD-102, AB-650, with counts of 205 to 318 questions each across 3 to 5 skill areas. Several more marked "coming" or announced. The site also tracks retired exams (AZ-500, MS-102, AZ-800, AZ-801), which doubles as content.
- **Guide anatomy (from AZ-900):** header stats (pass mark, areas, skills, questions, readiness percentage, best mock, weakest area), and five tabs: study plan, my schedule, practice, flashcards, mock exam. Skill areas show the official weighting. Each skill has a status (not started, learning, confident) and a practice count. "Practise this area" buttons. "Study this" links to posts, cheat sheets, tools, labs, paths.
- **Interactive lessons** per skill group, at a lessons URL.
- **Learning paths (10):** ordered post sequences ending in a quiz and a badge.
- **Hands-on labs (8):** step-by-step with tick-off, for example a break-glass alert, a report-only CA baseline, LAPS, passkey rollout, PIM approval.
- **Interactive explainers (3):** conditional access evaluation, token flow, compliance to CA.
- **Cheat sheets (10):** one printable A4 page each.
- **Glossary:** 120 terms, with letter chips and a filter.
- **Skill map roadmap and a progress page.**
- **Progress** is stored in the browser.

## 4. Tools section

57 tools, grouped, with the claim that they run in the browser and pasted tokens or logs are not uploaded. Groups and representative examples:

- **Decode and diagnose (14):** sign-in log explainer, SAML and JWT decoders, certificate decoder, email header analyser, CA visualiser, NSG rule tester, KQL explainer, error code lookups, a 3D-globe sign-in investigator that flags spray, fatigue and impossible travel.
- **Look it up (13):** tenant ID, GUID, AADSTS errors, Graph permission explainer, licence and SKU lookups, cmdlet translation (retired modules to Graph), timestamp and identity converters, resource ID parser, least-privilege role finder.
- **Plan and check (19):** tenant health check, email security grader, app permission risk check, attack path explorer, access map, role right-sizer, secret expiry tracker, "am I affected" planner, subnet planner, naming generator, M365 DNS checker, CA coverage matrix, policy and dynamic group rule testers, tenant drift checker, Intune conflict finder, Autopilot CSV checker, cost what-if.
- **Save time (11):** CA policy builder, user comms templates, change request generator, sandbox config builder, Win32 app command builder, KQL and Graph query builders, script library and KQL library with copy buttons, a practice quiz.
- **Reference pages (static, generated):**
  - AADSTS errors, about 350 codes in six categories, one page per code, the 61 most common with full fixes.
  - Licence SKUs, about 620 entries with GUIDs and service plans, category chips.
  - Graph permissions, about 1,000 entries with application and delegated IDs, a risk rating and least-privilege alternatives.
  - Compare pages, generated pairs (licences, permissions, Entra roles, Azure roles).
  - Deadline timeline, 60 dated changes with filter chips, countdowns, source links and a subscribable calendar feed.
  - Glossary.

Pattern worth noting: paste-in or upload tools that process locally, plus large generated reference sets keyed by stable IDs (SKU, GUID, error code).

## 5. Data, distribution and extras

- Open JSON endpoints under a versioned path (about 20 datasets: posts, deadlines, error codes, Intune errors, event IDs, Graph permissions, licence SKUs, well-known GUIDs, glossary, KQL, Azure regions, RBAC actions, service tags, tools), rebuilt daily, CORS-enabled, free with a link back.
- RSS feed, calendar feed, and llms.txt files for AI crawlers.
- A small dependency-free MCP server exposing eight read tools over the JSON.
- Browser extension (Edge and Chrome) and a Windows desktop app (Azure Estate Viewer).
- Personalisation page (all local): products you run, a custom domain to replace the placeholder in samples, deadline marking with ICS export, a morning brief, text highlights and notes with Markdown export, an offline pack, and a reset-everything button.

## 6. Likely tech stack (inference only)

- Static site generated at build time, deployed to Azure Static Web Apps. The generator or framework is not identifiable from the content. Slug URLs and generated JSON suggest a custom build script or a generator such as Eleventy or Astro, but that is a guess.
- Vanilla or light client-side JavaScript for rooms and tools. Room state in the browser, best times in local storage or similar (storage mechanism not named).
- Room content likely stored as structured data per room and rendered by a shared engine, which would explain the identical template and the shareable builder links.
- Offline pack implies a cache or service worker, but no manifest or worker was seen.
- Daily rebuild plus a deploy label suggests a scheduled pipeline.
- No backend, no accounts, so no server-side scoring or leaderboards.

## 7. Gaps and ideas for our own site

Our stated goal: an original site where the escape rooms are the main attraction, plus learn and tools. Ideas below are directions, not commitments.

### 7.1 Escape rooms (primary focus)

Gaps in what exists, as far as the static pages show:

- Mostly identity, Intune and mail. Little on Azure infrastructure, networking, storage, governance, Defender, Purview, Power Platform, Teams, SharePoint or Copilot.
- Single path to the answer, with the same three-lock arc every time.
- No visible leaderboard, streaks, badges or rank, only a personal best time. No visible team or classroom mode.
- Hints cost time but there is no visible partial credit or "explain my mistake" mode.
- The rooms look text and log based; there is room for richer simulated consoles.

Ideas:

1. **Wider topic map.** Azure networking (NSG, routing, private DNS), storage and key vault access, Azure Policy and governance, Defender and Sentinel triage, Purview and DLP, SharePoint and Teams sharing, Power Platform connectors, Copilot data oversharing, hybrid identity sync, licensing mix-ups, backup and recovery.
2. **Room formats beyond "find, fix, prove".** Multi-stage campaigns with a story over several rooms, a "spot the bad change" audit room, a change-review room (approve or reject a PR-like change), a triage queue room (rank five alerts), a cost leak room, a "design it right" room for architecture exams, and a compliance room with evidence collection.
3. **Branching and consequences.** Wrong fixes cause visible side effects (a new ticket, a manager message) rather than just a "no", so the player feels the cost of blunt fixes. Multiple valid fixes scored by quality (least privilege, minimal blast radius).
4. **Simulated consoles.** Fake but realistic admin portal views, a PowerShell or CLI terminal that accepts a small command set, KQL against a small dataset, and a DNS and mail header viewer. Keep a shared engine so a new room is data, not code.
5. **Scoring and progression.** Time, hints used, hardcore, and fix quality combine into a rank. Badges per exam domain, a skill radar, streaks, and a "rooms I should replay" list. Local only at first, optional sync later.
6. **Learning loop.** Each room maps to exam objectives, tracks which skills were exercised, and recommends a lesson, tool or lab afterwards. Missed hints feed a personal weak-area list.
7. **Daily and weekly cadence.** A daily mini-incident, a weekly featured room, and seasonal events. Shareable result grids in the Wordle style.
8. **Room authoring.** Keep the "room as one JSON document" idea, with a visual editor, validation, a gallery of community rooms (via links or a repo), and an import and export format. This is the strongest extensibility lever.
9. **Team modes.** Same-link rooms with a shared timer for classrooms, or a facilitator view with the answer key and a debrief script. Useful for training and interviews.
10. **Accessibility and comfort.** No-timer practice mode, reduced motion, keyboard-first play, screen reader friendly logs, dyslexia-friendly font option.
11. **Difficulty ladder.** Keep paired variants (gentle then hard) but also add "guided" rooms with a walkthrough for beginners.

### 7.2 Learn

- Cover more exams and fresh product areas (Copilot, Purview, Defender, Fabric, Power Platform) and keep an exam retirement tracker.
- Adaptive practice: spaced repetition for flashcards, targeted questions from missed room skills, mock exams that mirror official weightings.
- Scenario-based lessons that reuse the room simulators, so lessons and rooms share engine pieces.
- Writing our own question bank is a large effort. Plan it as a content pipeline (schema, review, difficulty tags, explanations), never copy or paraphrase another site's questions.

### 7.3 Tools

- Start with a small set of high-value, client-side tools that pair naturally with the rooms: token and SAML decoders, email header analyser, DNS and mail authentication checker, CA what-if, KQL explainer, error code lookup, naming and subnet planners.
- Reference datasets: build them from official public sources (Microsoft Learn, Graph metadata, public service tag files) with clear provenance, rather than scraping another site.
- Offer our own open JSON and an MCP server later if the datasets grow.

### 7.4 Platform

- Static site with a shared room engine and JSON content is a good fit. A possible stack to evaluate: a static framework (Astro or Eleventy), TypeScript for the engine, local storage or IndexedDB for progress, and Cloudflare Pages, GitHub Pages or Azure Static Web Apps for hosting.
- Optional later: accounts, cloud sync, leaderboards, and teacher dashboards, via a small serverless backend.
- Test strategy: schema validation for room files, an automated "solver" test that proves every room is winnable, and visual checks on the consoles.

### 7.5 Originality and legal notes

- Write all scenarios, characters, log data, copy and question text from scratch. Use our own tenant name and cast, our own visual identity and layout, and our own difficulty and naming scheme.
- Borrow only ideas that are generic (three-stage structure, hints costing time, local best times). Even so, differentiate the mechanics so the site feels like its own thing.
- Use Microsoft Learn as a reference with links, keep trademark use factual, and include a "not affiliated with Microsoft" disclaimer.
- Check Microsoft documentation licensing before reusing any text or data. When unsure, link instead of copy.

## 8. Suggested next steps

1. Play three rooms in a real browser (easy, medium, hard) and record the interaction details this reference could not capture: case-file UI, hint behaviour, terminal commands, scoring and persistence.
2. Decide the room data schema (scene, evidence, actions, consequences, proof, debrief) and prototype the engine with two original rooms.
3. Pick the first ten rooms, with a wider topic spread than the reference site, and map each to exam objectives.
4. Choose the platform stack and hosting, then scaffold the repo with a site shell, theme and search.
5. Plan learn and tools as phase two, starting with a handful of tools that support the rooms.

## Source URLs read

All under https://azureblog.co.uk: /play/, the ten room pages, /play/daily/, /play/build/, /me/, /learn/, /learn/exams/az-900/, /tools/, /errors/, /licences/, /graph-permissions/, /glossary/, /compare/, /timeline/, /about/, /open-data/.
