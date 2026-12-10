# 0023: What a release is

Status: PROPOSED
Tier: ask-first

Task #355 (epic #282, builds and releases). The owner decides, because a release is a promise to readers and nothing goes public before a launch decision (CLAUDE.md, `docs/vision.md`).

## Decision

Proposal: a release is a dated snapshot of the knowledge base, named by calendar (`kb-2026.12`), and the format of the exported bundle carries its own separate small version number (`format 1`). Two numbers, two jobs, never mixed. Until launch, every release is private.

In plain words: the date tells readers how fresh the facts are, and the format number tells programs whether they can read the file.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Calendar snapshot only | No | `kb-2026.12` and nothing else | Readers get a freshness date, but a tool reading the bundle cannot tell if the file layout changed under it |
| Semantic version of the bundle format only | No | `1.0.0`, `1.1.0`, `2.0.0` | Good for programs, but says nothing about how current the facts are, which is what a reader of a knowledge base cares about |
| Both, kept apart | Yes | `kb-2026.12` plus `format 1` | Each number answers one question |

Worked example for each, against the repo as of 2026-12-04. Today `content/kb/` holds 3 pins, 93 facts, 7 knowledge records and 0 change events (counted from the folders; the issue text said about 100 Graph facts, the real count of fact files is 93).

- **Calendar only.** Cutting a release today gives `kb-2026.12`, holding those 103 records. A later snapshot in January would be `kb-2027.01`. If the record layout changed in between, nothing in the name says so.
- **Format version only.** Today's layout is `format 1`. Adding a field to the fact record in January would be `format 1.1`. A reader holding "format 1.1" cannot tell if it came from last week or last quarter, and the 93 facts could be stale.
- **Both.** The December cut is "kb-2026.12, format 1". A January cut with a new optional field is "kb-2027.01, format 1.1". A breaking layout change is "format 2" and is announced in the release notes (#357). A second cut in the same month gets a suffix, "kb-2026.12.2".

## What is in a release

- All records that passed the gate (#356) at the time of the cut: pins, facts, knowledge records, change events.
- The deterministic export bundle (#360), the release notes (#357) and the list of pins with commit ids, so a reader can see what each fact was read from.
- Not yet known: the exact bundle layout and the gate rules, because #356, #357 and #360 are not built yet. This record fixes only the naming and the promise, not the contents list.

## Who may cut one

- A release is cut by a person or by a task that passed the gate and was reviewed by an independent session. The author of a record is not the one who approves the cut.
- Until launch, any cut is private (see below) and an agent may cut it after the gate passes, then tell the owner in the daily brief.
- The first public release, and any change to what a release promises, is the owner's decision (ask-first).

## What a private release means before launch

- The snapshot name and bundle exist in the private repo or private preview only (the private preview host under a private subdomain, per project memory). Nothing is published, nothing is announced.
- It is allowed to be wrong in ways a public release must not be. The release notes say "private snapshot, not for readers".
- Private releases still use the same naming, so the first public release is just the first one marked public, not a new scheme.

## What readers see

- Every page and export shows "Knowledge base kb-2026.12" and the date the snapshot was cut.
- Each record keeps its own `retrieved` date from its pin, so a reader can see a fact older than the snapshot.
- The format number appears only in the bundle's metadata, not on pages.

## What a release promises readers (proposal, for the owner)

- That every fact in it has a pinned official source and passed review, and nothing more.
- Not a promise: that it is complete, that it is current today, or that it is legal or security advice. The disclaimer wording is a separate task (#563).
- A fact later found wrong is marked disputed in the next release and listed in its notes (see the wrong fact runbook, #395).

## Reason

Facts age, formats change, and those are different questions, so one number cannot answer both. Calendar names cost nothing to produce and need no judgement about what counts as a "major" change. Assumption: a monthly cadence is enough early on, because change tracking (epic #178) is not live yet.

## What this does not decide

- The release cadence beyond "when the gate passes".
- The bundle layout, the gate rules, the release notes generator (#356, #357, #360).
- Where a public release is hosted, and the launch decision itself.

## Recommendation (needs the owner)

Adopt "both, kept apart", with private releases only until the launch decision. Default if there is no answer: this record stays PROPOSED, and agents may use the names `kb-YYYY.MM` and `format N` for private snapshots only.

## Revisit on:

The first public release, or when the bundle export (#360) is built and shows the format needs more than one number.
