# 0028: Trial of batch merging for record-only PRs

Status: DECIDED on 2026-12-13 (the owner, project card "build A, judge Tuesday morning, extend if needed, org move only if A is not fast enough")
Tier: ask-first (workflow file, a guardrail path, so the owner merges by hand)

## Decision
The merge bot treats a PR whose every file is under `content/kb/knowledge/` as record-only and merges it without waiting for the main CI run after each merge. One main run starts per batch.

Plain words: record PRs no longer queue up one at a time behind a 9 minute main CI run. The safety net is a cap of 5 merges that no green main run covers yet, and the red-main freeze.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| How to speed up merges | Batch merging in our bot, personal account | Org plus GitHub merge queue | Same speed for our traffic, about 2 hand merges instead of 4 to 6, no repo move, easy undo |
| What counts as record-only | Files under `content/kb/knowledge/` only | Also pins, audits | Last 12 merged PRs touched only that folder; pins have their own bot rule |
| Cap | 5 uncovered commits | Higher or none | Bounds how many merges a bad combination can sit under |

## Reason
Main CI averages about 9 minutes (last 100 runs: 78 green, 21 cancelled, 0 red), and the bot waited for it after every merge, so it landed 5 to 6 PRs an hour and passed PRs waited 40 to 90 minutes. Full design, risks and the bot behaviour: claude-workspace `docs/decisions/0014-batch-merge-record-only.md`. Main risk: two record PRs that pass alone can fail together (a cross-reference or cycle between records), found one cycle later. Not yet known how often.

## Trial and revisit
Starts when this PR merges. Judged Tuesday 15 Dec 2026 morning on merges per hour, wait from review pass to merge, red or cancelled main runs and any bad combination. Extend the trial if the numbers are unclear.
Undo: empty `batch-paths` in `.github/workflows/merge-bot.yml` (a guardrail PR).

Revisit on: 2026-12-15, or at once if a bad combination lands on main.
