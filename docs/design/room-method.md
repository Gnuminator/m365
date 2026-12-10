# Room method: how we design, source, verify, test and time original escape rooms

**Status 3 Dec 2026: backlogged.** The owner decided Play comes after the knowledge base. This method stays as ready reference and is not scheduled. When Play starts, the owner plays the rooms himself (he is strong in endpoint management and weak in Azure, so Azure rooms need extra care in verification). Nothing below should be read as current work.

This is the worked example for the fundamentals map (`docs/design/fundamentals-map.md`). It answers the owner's questions of 3 Dec 2026: how do you make a room without knowing how, how do you get the facts, how do you verify them, how do you test a room, and how do you decide how long it takes. It describes a method. It builds no feature.

Labels: **Known** (checked in this repo or a named source), **Assumption** (we believe it, not verified), **Not yet known** (needs an answer). Nothing here is legal advice.

## 0. Where we are today

Known, from the repo:

- Five rooms plus a tutorial room exist in `content/rooms/`, built on four puzzle types (choice, command, dragdrop, misconfig) in `docs/engine.md`.
- `content/validate.py` checks structure only: shape, index, answers in range, regexes compile, no em or en dashes.
- The facts in the rooms are labelled **(guess)** in `docs/design/rooms.md`: "re-check against Microsoft Learn before launch". No room has been audited (issue #15 is open).
- No room has been played by a human. The `estMinutes` values (20 to 30) are guesses. A word count of the text a player reads before solving (intro, story, prompts, options) gives 250 to 460 words per room, about two to three minutes of reading. So the other 17 to 27 minutes of each estimate is a guess about thinking and clicking, with nothing behind it.
- Premise overlap exists with the reference site. Our "Locked Directory" (Conditional Access locks everyone out, break-glass accounts, report-only) matches the theme of two rooms in `docs/research/azureblog-reference.md`. Themes are common admin knowledge and not ours or theirs. The story, data and puzzles must still be our own, and today nobody has checked that. See section 2.

Not yet known: whether the owner, or anyone, finds the current rooms fun or clear. That is exactly what playtesting is for.

## 1. What a room is, in one paragraph

A room is a small teaching story. A realistic fault hits a made-up company. The player reads evidence, finds the real cause, applies a fix that does not break anything else, and proves it worked. Every puzzle exists to make the player practise one real admin skill. If a puzzle can be solved without that skill, it is decoration and should be cut.

## 2. Designing originally

### 2.1 What "original" means here

Ideas, themes and facts are free to use: "a Conditional Access policy locked everyone out" is a real incident type that any admin knows. What we must not copy is expression: their scenario text, characters, evidence data, question wording, puzzle sequences, names, layout. The reference notes already say this. This section turns it into a check.

Assumption: copying expression is the line that matters. Not yet known: whether the owner wants a legal opinion. Not needed while the repo is private, worth a thought before any launch.

**Originality rules for every room:**

1. Start from a real failure in our own source list (section 3), never from a reference room.
2. Write the room brief (2.3) before any room text. The brief names the learning objective and the fault, not a story.
3. Do not open the reference site while writing a room. The reference notes in `docs/research/` are enough.
4. Originality check in the audit: the auditor lists the closest room on the reference site (by theme), and states in two lines how ours differs in cause, evidence, cast, puzzle shapes and fix constraints. If the only differences are names, the room goes back.
5. Prefer fault angles the reference does not cover or covers lightly: Defender and Purview, Key Vault and managed identity, tenant baseline drift, licensing and group assignment, hybrid identity, Azure networking, cost and governance. Record the angle in the brief.

### 2.2 Design method in six steps

1. **Pick the skill.** One sentence: "After this room the player can ...". Tie it to a real source: a Microsoft Learn skill or exam objective, or a task the owner actually does. One room, one main skill, up to three supporting ones.
2. **Pick the real fault.** A fault has a root cause, the symptoms users report, the evidence an admin can find, one or more tempting wrong causes, the correct fix, and what a careless fix breaks. Draw it as a small fault tree before writing story.
3. **Pick the evidence.** What would the player really see: a sign-in log entry, a policy JSON, a message trace row, a KQL result, a bounce text. Use real formats and real error codes (checked, see section 4). Fake only the names.
4. **Shape the puzzles as three phases.** Find (read evidence, name the cause), Fix (choose or build the repair under constraints), Prove (show it worked and nothing else broke). The existing proposal in `room-schema.md` already names these phases.
5. **Add pressure honestly.** Story pressure (a board call at 9) and constraints ("restore access without opening it to everyone") are good. Fake urgency that changes the answer is not.
6. **Write the debrief last.** What happened, how to fix it for real with portal paths and commands, how to stop it recurring, where to learn it properly. This is where the learning actually lands.

### 2.3 The room brief (template, planned for `docs/design/room-brief-template.md`, not yet created)

A brief is one page, written before the room, and reviewed before any room text exists.

| Field | Content |
| --- | --- |
| Skill | "After this room the player can ..." |
| Audience | Beginner, intermediate or advanced, and what we assume they already know |
| Objective source | Learn objective, exam skill, or a named real task |
| Fault tree | Root cause, symptoms, tempting wrong causes (decoys), correct fix, side effects of wrong fixes |
| Evidence list | Each item the player can read, its format, which source says the format is real |
| Puzzle plan | Phase, puzzle type, the skill it trains, how a wrong answer is explained |
| Constraints | What the fix must not break |
| Prove step | What counts as proof |
| Scenario source | Where the fault came from (section 3), including an owner story if any |
| Originality note | Closest reference room, and how ours differs |
| Difficulty score | From the rubric (2.5) |
| Time estimate | First estimate from the formula (section 7) |
| Open questions | Anything we do not know yet |

### 2.4 Puzzle patterns (the catalogue)

Each pattern says what skill it trains and which engine feature it needs. "Needs" marks gaps against the four engine types.

| Pattern | Trains | Engine today | Needs |
| --- | --- | --- | --- |
| Read the evidence | Reading a log or error and naming the cause | `choice` | Better: log viewer, and evidence pinning (issue #10) |
| Pin the proof | Showing why, so guessing fails | not available | Evidence gate (proposed in `room-schema.md`) |
| Decode the code | Knowing an error or status code | `choice` or `command` | None |
| Order the steps | Knowing a safe sequence (incident response, enrolment, rollout) | `dragdrop` | None |
| Sort with decoys | Telling similar things apart (roles, DNS records, policy kinds) | `dragdrop` | None |
| Spot the bad setting | Reviewing a config for risk | `misconfig` | Consequence text per wrong flag |
| Write the query | Hunting with KQL, PowerShell, Graph | `command` | Better accept rules, more than one shell |
| Choose the least privilege fix | Role and scope judgment | `choice` | None |
| Trade off | Fixing without breaking something else | `choice` with consequences | `optionFeedback` display (exists in data, not shown) |
| Prove it | Verifying the fix and its blast radius | `choice` or a mini simulation | Simulated check (a "run the test" panel) |
| Triage under noise | Picking the one real event among decoys | `misconfig` or evidence pin | Larger evidence sets |

Rules: no two puzzles in a room use the same pattern back to back. Each puzzle names its trained skill in `learning.skill`. Every wrong option gets an `optionFeedback` line that says what it would break. A decoy that no learner could believe is wasted.

### 2.5 Difficulty rubric (Assumption: to calibrate with data)

Score each factor 0 to 2 and add them up. The totals give the label. Calibration is in section 7.

| Factor | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Faults at once | One | Two independent | Two or more that interact |
| Evidence volume | A few lines, cause visible | A page, cause needs reading | Several sources, cause needs correlating |
| Prior knowledge needed | Names only | One service concept | Concepts across services |
| Decoys | Obvious | Plausible | Plausible and close to the truth |
| Fix constraints | None | One | Two or more |
| Wrong-fix cost | Message only | Visible side effect | Compounding side effect |

| Score | Label |
| --- | --- |
| 0 to 3 | Beginner |
| 4 to 7 | Intermediate |
| 8 to 12 | Advanced |

Existing rooms are labelled by feel. A first job is to score them and see whether the labels survive.

## 3. Where the knowledge comes from

Sources are ranked. Higher tiers can establish a fact. Lower tiers can only suggest a scenario.

| Tier | Source | Can it establish a fact? | Use in a room |
| --- | --- | --- | --- |
| 1 | Microsoft Learn, product documentation, official error code references, release notes, official troubleshooting pages | Yes | Facts, formats, portal paths, limits |
| 2 | Microsoft blogs and Tech Community, support articles, known issues pages, well known MVP and vendor write-ups | Yes if it agrees with Tier 1 or with a test; otherwise "reported" | Edge cases and real gotchas |
| 3 | Reddit, forums, social posts | No. Leads only | Discover which faults real admins actually hit and how symptoms are worded. Confirm in Tier 1 or a tenant before use. Manual curation only (the owner's earlier rule) |
| 4 | The owner's own practical experience | As a scenario and priority source. Facts still get checked | Which faults are realistic, which fixes people really apply, what is missing from documentation |

### 3.1 Scenario discovery loop

1. Pick an area and a Learn objective (coverage map, issue #20).
2. Collect candidate faults: Tier 1 troubleshooting pages and error lists, Tier 2 known issues, Tier 3 threads (curated by a human), Tier 4 stories.
3. Score each candidate: how often it happens (a guess unless data), how much it teaches, whether it can be shown with simulated evidence, whether it can be reproduced in a tenant.
4. Write the brief for the best three. Pick one.

### 3.2 The owner's stories

The owner is the best source we have for what matters in practice. Rule: stories come from experience, never from anything confidential. The owner says they can publish freely (fundamentals map, section 3.0), so the only rule we keep is: nothing confidential and nothing taken from a private or third party system.

Capture method: a 15 minute prompt. Plain answers, voice notes are fine, we write them up.

1. What broke, as the users saw it?
2. How did you find the real cause? What did you look at first, and what wasted your time?
3. What fixed it? What would have made it worse?
4. What do juniors usually get wrong here?
5. What would you check to know it is really fixed?

We strip names, tenants and details, rebuild the story around a fictional company, and mark the brief `scenario source: practitioner`.

### 3.3 Fetching sources

Not yet known: whether agent sessions can fetch and read Microsoft Learn pages reliably at scale, and what the reuse terms are. A trial is already queued (issue #36). Until it runs, assume sources are read by an agent session with web access and recorded as Source records (content model, section 3.2) with the retrieval date. Never rely on memory for a fact.

## 4. How facts are verified

A room has more places for a fact to be wrong than a guide does. Verification has five separate checks, because they fail separately.

1. **Claim check.** Every technical statement in the room (evidence, options, answers, hints, explanations, debrief) is a claim. The author keeps a claim ledger: id, text, where used, source or test. The auditor, a different session, marks each claim supported, partly supported or unsupported, with the source link. Unsupported claims are fixed or cut before merge.
2. **Puzzle logic check.** Is the answer key correct, is it the only correct answer, and are the wrong options truly wrong? A common failure is two defensible answers. The auditor tries to argue for each wrong option. If one can be defended, the puzzle is rewritten.
3. **Realism check.** Error codes, log field names, portal names and paths, command names and parameters exist and mean what the room says. This is the most likely place for an agent to invent something convincing.
4. **Link check.** Every `learnLinks` and `learning.docs` link resolves and says what we say it does.
5. **Originality check.** As in 2.1.

A sixth check is optional until a tenant exists:

6. **Reproduction.** Someone makes the real fault happen in a tenant and confirms the symptoms and the fix match the room. It earns the room a Level 2 label. See the labels in the content model, section 5.

A room trust record (extends the content model verification record):

```
verification:
  level: 1                       # 1 docs checked, 2 reproduced in tenant
  claimLedger: claims.yaml       # beside the room file
  logicChecked: 2026-12-10
  realismChecked: 2026-12-10
  playtests: 3                   # count, with dates in the playtest log
  checkedBy: "auditor session / owner"
```

Rule: a room is published to the private preview only with checks 1 to 5 passed. A claim ledger can be short. The point is that every claim has a named source.

## 5. How rooms are tested

Five layers. Each finds different problems. None replaces the next.

| Layer | What it checks | Who or what runs it | Cost |
| --- | --- | --- | --- |
| L0 Static checks | Structure, answers in range, dashes, links, claim ledger present, no hint that gives the answer away in plain text (heuristic) | Preflight, CI | Free, every push |
| L1 Solver test | Playing the room through the engine from the answer key succeeds, and a deliberately wrong run fails at every puzzle. Catches broken answer keys | Node test in CI | Free |
| L2 Browser test | The room loads on desktop and phone widths, keyboard-only play works, no console errors, basic accessibility scan | Playwright (issue #9) | Small CI time |
| L3 AI playtest | Clarity, ambiguity and guessability. A fresh agent session plays with no answer key and a stated persona | A playtester agent | Usage, no humans |
| L4 Human playtest | Fun, clarity, real time, where people get stuck | The owner and a few others | Human time |
| L5 Tenant reproduction | Is the fault and the fix real | The owner or a later automated browser run, on the demo tenant | Needs the tenant |

### 5.1 AI playtest (L3), and what it can and cannot tell us

How: a fresh agent is given only the room as a player sees it (rendered text, not the JSON with answers) and a persona such as "junior admin who knows what Entra is but has never used Conditional Access" or "senior admin". It plays, thinks aloud in a log, and answers: where was I confused, which wrong option nearly worked, which hint helped, what did I need to look up.

A second pass tests guessability: give the agent only the options and prompts with the story removed. If it solves the puzzle with common sense alone, the puzzle does not train the skill.

What it tells us: ambiguity, bad wording, answer leaks, weak decoys, missing context.

What it cannot tell us: how long a human takes (an agent reads instantly), whether it is fun, whether a beginner really knows what the persona is told. AI playtest time and human time must never be mixed. Assumption: an agent playtest is a useful filter before humans spend time. Not yet known how accurate. We will compare it against human findings on the first rooms and record the result.

### 5.2 Human playtest (L4)

- First rooms: the owner plays one or two as an expert, but an expert is a poor stand in for a beginner. Treat his timings as the floor, not the estimate.
- Target players: Not yet known who. Candidates are colleagues or friends who are junior or intermediate admins (decision D3 in the fundamentals map).
- Protocol: 3 to 5 players per room, one at a time, screen shared or recorded with consent. They think aloud. A note taker, human or agent, records: start and finish times, hints used, wrong attempts per puzzle, the minute they got stuck, what they said.
- Playtest log per room, kept in the repo as `playtests/<room>.md` with player level only (no names): date, persona, total minutes, per puzzle minutes, hints, wrong attempts, notes.
- Pass bar (Assumption, to calibrate): at least 4 of 5 target players finish, no puzzle where 3 of 5 needed more than 2 hints, no puzzle with a recurring "I did not understand the question" note.

### 5.3 Definition of done for a room

Brief approved, room written, L0 to L2 green, claims checked (4.1 to 4.5), L3 run and issues fixed, at least one human playtest, trust record filled, estimate set from section 7. L4 with target players and L5 tenant reproduction are required for a "Playtested" or "Reproduced" badge, not for the private preview.

## 6. Room labels shown to a visitor

Proposal (decision under the content model, tell-after): three small honest badges on a room card. "Facts checked" (claims, logic, realism and links passed), "Played by N" (human playtests done), "Reproduced in a tenant" (L5). A room with none shows "Draft". This reuses the trust levels in the content model and does not invent a new system.

## 7. How long does a room take

### 7.1 First estimate (before anyone has played it)

A formula, labelled Assumption, so every new room gets a consistent first number and not a guess:

```
estimate = reading + puzzles + hints and mistakes
reading  = words the player reads in the story and prompts / 150 words per minute
puzzles  = sum over puzzles of: choice 1.5, order 2, dragdrop 3, misconfig 4, command 4 minutes
hints and mistakes = 25 percent of the puzzles sum
```

Round up to the nearest 5 minutes. Treat the result as the number for an experienced admin who has never seen the room.

Worked check against an existing room, so the formula is not trusted blindly: "The Locked Directory" has about 460 words (3 minutes reading), five puzzles (choice, choice multi, misconfig, dragdrop, choice, so roughly 1.5 + 1.5 + 4 + 3 + 1.5 = 11.5), plus 25 percent (about 3). That gives about 17.5, rounded to 20. The recorded estimate is 20. This agrees by coincidence of the guess, which is no evidence the formula is right. The per type minutes come from our judgment and have no data behind them yet.

### 7.2 Calibration (the real number)

1. After each human playtest, record total and per puzzle minutes (5.2).
2. With 3 or more plays, replace the estimate with the median of finish times for that room's target level.
3. With 5 or more plays, show a range: the 25th to 75th percentile, for example "15 to 25 minutes".
4. Fit the per type minutes in the formula to all the measured puzzles, so new rooms start from data. After the first ten playtests, re-fit once and record the change in a decision file.
5. Label the source on the card: "estimate" until measured, "measured from N plays" after.

### 7.3 Do we collect timings from visitors

The site has no accounts and stores progress on the device. Collecting finish times from the public would help calibration and raises privacy questions. Not needed for the private preview. Decision deferred to launch planning (fundamentals map, area on metrics).

## 8. The pipeline and the roles

Brief, then draft, then static checks, then audit, then AI playtest, then human playtest, then publish.

| Step | Role | Notes |
| --- | --- | --- |
| Pick skill and fault, write brief | Planner with a researcher | Researcher returns a short fact sheet with sources. The owner can be asked for a story |
| Review the brief | Auditor | Checks the fault tree, difficulty score, originality note |
| Write the room | Lane worker | Writes JSON and the claim ledger |
| Static and solver checks | Preflight | Automatic |
| Audit (claims, logic, realism, links, originality) | Auditor, different session | Findings by severity |
| AI playtest | Playtester agent | Persona runs, report with fixes |
| Human playtest | The owner and others | Playtest log |
| Estimate and publish | Planner | Per the operating model's merge rules |

The new roles (researcher, playtester) and the skills they need are listed in the shared repo's `docs/fundamentals-map.md`, because they apply to every project, not only this one.

## 9. What exists, what is missing, who decides

| Piece | Exists | Missing | Who decides |
| --- | --- | --- | --- |
| Engine and four puzzle types | Yes | Evidence gate, per option feedback display, consequences, simulated check, clock (issue #10) | Us |
| Room structure validator | Yes | Brief, claim ledger and trust record checks | Us |
| Room brief template | No | Write it | Us |
| Claim ledger format | No | Write it | Us |
| Difficulty rubric | Draft here | Calibrate on the first rooms | Us |
| Scenario sources and discovery loop | Draft here | An owner story intake, a Tier 1 source trial (issue #36) | The owner for stories, us for the rest |
| Originality check | Draft here | Add to the audit checklist (issue #7) | Us |
| Solver test and browser test | Partly (engine tests exist) | Per room solver, Playwright (issue #9) | Us |
| AI playtester | No | Agent and skill in the shared plugin | Us |
| Human playtest protocol and log | Draft here | Playtesters, consent, a place to keep logs | The owner chooses the players |
| Time estimate formula and calibration | Draft here | Real play data | Us |
| Room trust badges | Draft here | UI after the framework decision | Us (tell after) |
| Tenant reproduction | No | The demo tenant (issue #29) | The owner (tenant), us (method) |

## 10. What we recommend first for rooms

1. Adopt the brief template, claim ledger and trust record, and add them to the validator.
2. Run the new method on the five existing rooms as the pilot. That is issue #15 made larger: claims, logic, realism, links, originality, then one AI playtest each. Expect findings. The result calibrates the method as much as it fixes the rooms.
3. The owner plays one room and tells us what felt wrong. That costs about 30 minutes and is the cheapest real data we can get.
4. Only then write new rooms (issues #11 to #14), one at a time, with a brief first.
5. Pause engine v2 until the pilot shows which features matter (issue #10 stays queued).
