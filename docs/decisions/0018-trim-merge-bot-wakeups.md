# 0018: Trim the merge bot's wake-ups to save Actions minutes

Status: DECIDED on 2026-12-03 (the owner, in the project chat: trim the merge bot's wasted runs now)
Tier: ask-first (it changes `.github/workflows/merge-bot.yml`, a guardrail path, so the owner hand merges the change)

## Decision
The merge bot caller wakes only for events that can change the answer, and its backstop schedule runs every third hour instead of twice an hour.

In plain words: the bot stops starting a runner for events where it has nothing to do. Merge rules and safety checks are unchanged.

## Why now
Measured on 3 Dec 2026 (`docs/research/actions-minutes.md`, PR 652): 643 of the 2,000 monthly Actions minutes were used in about nine hours, 384 of them by the merge bot in 607 runs. Every run that reaches a runner bills at least one whole minute, even one that ends after a few seconds. Of the 607 runs, 220 were skipped by the `if` filter (free) and 387 ran. A count of those 387 by trigger (Measured, run list and jobs of 3 Dec 2026):

| Trigger | Runs that used a runner | Minutes (job rounded up) |
| --- | --- | --- |
| Comment containing "Review by " | 124 | 120 |
| Label events | 97 | 97 |
| CI finished | 161 | 163 |
| Manual start (stopgap loop) | 11 | 11 |

## What changes
| Trigger | Before | After | Why it is safe |
| --- | --- | --- | --- |
| Label | any of ready-to-merge, hold, needs-owner, major-release, added or removed | ready-to-merge added; hold, needs-owner or major-release removed | Adding a block label can only stop a merge, never allow one. Removing one can allow it, so that still wakes the bot. |
| Comment | any comment containing "Review by " | only a PASS line (`: pass at `) on a PR that already carries ready-to-merge | The reviewer posts the pass and adds the label a second later (`docs/autopilot/reviewer.md` step 6), and the label wakes the bot. A pass on a PR that already has the label (a re-review after a branch update) still wakes it. A "not yet" never allows a merge. |
| CI finished | every green CI run | only a green `push` run on main | A PR is reviewed only after its checks are green, and the pass comment or label wakes the bot. A green main run still lifts the red-main pause after a hand merge. CI that the bot starts itself is waited for inside its own run (decision 0017). |
| Schedule | minutes 17 and 47 of every hour | minute 17 of every third hour | It is a backstop. At two runs an hour it alone would cost about 1,440 minutes a month, 72 percent of the allowance. |

## Estimate of the saving (Estimate, not measured after the change)
Same activity as 3 Dec: about 270 of the 391 bot minutes would not start a runner (comments about 100, label events about 40, CI finished about 135). That is roughly 120 minutes for the same day instead of 391, about 70 percent less. The 391 does not yet include the schedule, which started late on 3 Dec: at twice an hour it would add 48 runs a day, and every third hour it adds 8. The first full day after the change shows the real figure with `node scripts/board/actions-minutes.mjs`.

## Cost of the change, said plainly
- A PR that has the label and a pass but whose CI finishes after the pass waits for the next wake: another comment, label or main run, or up to three hours for the schedule. Reviewers pass only after green checks, so this should be rare. Recovery: remove and add `ready-to-merge`, or start the Merge bot workflow by hand.
- If a lost wake-up turns out to hurt, the schedule interval is the dial: every second hour costs 360 minutes a month, hourly 720.

## What this does not decide
- CI itself used 255 minutes on 3 Dec, more than the bot after this change. Cutting that (for example not running CI again on main after every merge) is a separate decision.
- Whether Actions refuses runs at zero minutes. Not yet known.
- The same change in the `claude-workspace` caller template: a follow-up PR.

## Revisit on:
After the first full day with this change, using the Actions minutes script.
