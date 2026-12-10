# 0017: Merge while behind main when no file overlaps, and pause merges while main is red

Status: DECIDED on 2026-12-03 (the owner, chose option A on a decision card, then confirmed in words in the project thread at 21:33 UTC)
Tier: ask-first (it changes the merge bot, a guardrail path, so the owner hand merges the change)

## Decision
The merge bot may merge a passed, green PR that is behind main, as long as no file changed on main since the PR branched is a file the PR changes. The bot also pauses all merges while the latest main CI run is red, except for a PR labelled `fixes-main`.

In plain words: a merge no longer makes every other waiting PR stale, and a broken main stops the line until it is fixed.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| How to stop merges making other PRs stale | A: allow behind when no file overlaps, plus red main freeze | B: keep the up-to-date rule, but accept an earlier pass after a merge-main-only update | A has the smallest build and removes the stall at its cause. B still needs an update and a CI run for every PR after every merge |
| | | C: the bot updates branches itself, one PR at a time, plus B | Best guarantee (every PR is tested on top of the latest main), but needs a token that can start CI, a queue, and B as well. Bigger build. Kept as the follow-up |
| | | D: no change, reviewers cycle PRs by hand | About 2 to 3 minutes per PR and wasted cycles when two reviewers race. Used only until A is live |

## Reason
Facts, measured on 3 Dec 2026 in this repo: every merge puts about 2 commits on main (the merge of main into the branch, then the PR merge), so every other ready PR is behind within minutes. The bot refuses a PR behind main, and a review pass names one exact commit, so each ready PR needed an update, a CI run (about a minute), a fresh pass comment and then a merge, and the next merge undid it. Cycling by hand got 273, 620, 612, 616, 619, 624, 617, 632, 634, 636 and 622 through, but a PR lost the race to other merges two times in a row. The merged files in those cycles were byte identical to the passed version each time, so the repeated review added nothing.

The risk A accepts: two PRs that are each fine alone but clash together (for example a validator change and a record that the new rule rejects, in different files) would both land. Main CI runs after each merge and would catch it, and the red main freeze stops further merges until it is fixed. Assumption: this is rare at our volume and mostly docs.

## What the bot checks now, and what is unchanged
- Unchanged: CI green at the head commit, a pass comment naming that exact commit, no conflicts, not a draft, no `needs-owner`, `hold` or `major-release`, no guardrail path.
- New, when behind: it lists the files changed on main since the PR branched (up to 300) and refuses if any is a file the PR changes, counting a renamed file under both names. More than 300 files or a failed lookup counts as behind. It checks again just before the merge.
- New, red main: the latest finished run (success, failure or timed out) of the post-merge workflow on main decides. A red run pauses all merges. A PR labelled `fixes-main` is exempt so a fix can land. The pause lifts by itself when a green run finishes on main, because a green main run now wakes the bot.
- Both switches are off by default in the shared workflow. This project turns them on in its caller.

## Disagreement
None. I (the reviewer thread) recommended A. The owner asked why option C was not better, I weighed it again after he clarified that GitHub and other service tokens are fine (only paid Claude API use is to be avoided), and he still chose A for now.

## What this does not decide
- Whether to later move to C (the bot updates one PR at a time) plus accepting an earlier pass after a merge-main-only update. That is the follow-up if a clash ever lands on main.
- Changes to reviews: the pass is still tied to one commit, and a reviewer still reads the PR at its head commit.

## Revisit on:
A clash landing on main after this is live, the first red main freeze, or when the number of ready PRs per hour grows past what cycling covers. Otherwise review at the Saturday 5 December afternoon review.

Built in: claude-workspace PR 12 (the workflow, tests, template), then a second m365 PR that bumps the pin, turns the switches on and widens the wake-up condition. Both are guardrail paths, so the owner hand merges them.
