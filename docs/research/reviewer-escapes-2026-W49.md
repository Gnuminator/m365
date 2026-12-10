# Reviewer escapes, week 2026-W49

Task #333, area #290, epic #279. Question: how often did something wrong get past the reviewer? The reviewer is one model checking another, so we re-review a sample with a different session and count.

## Sampling rule

Written down before the draw, so nobody picks the PRs they like.

1. Take every PR merged in one ISO week (Monday 00:00 UTC up to the next Monday).
2. Order them by merge time, oldest first (ties by PR number).
3. Keep the 3rd, 6th, 9th and so on.
4. Stop at five.

The draw is done by `node scripts/board/sample-merged.mjs --week 2026-W49`. The rule is tested in `tests/board/sample-merged.test.mjs`.

## The draw (taken 2026-12-04, week still running)

154 PRs merged so far this week, five drawn:

| PR | Merged (UTC) | Title |
| --- | --- | --- |
| #2 | 2026-12-03 13:28 | Add azureblog play, learn and tools reference research |
| #31 | 2026-12-03 13:34 | Add board guide and issue template |
| #42 | 2026-12-03 13:56 | Use shared CI workflow and add branch cleanup (dry run) |
| #67 | 2026-12-03 15:36 | S1: test cloning Microsoft docs repos from sessions and Actions |
| #96 | 2026-12-03 16:21 | Pin slice 1 source repos with licences read |

Limits of this draw:

- The week is not over, so a later run of the script gives a longer list and a different set after the first few. Rerun it on Monday for the final W49 draw.
- All five drawn PRs are from the first day, before the autopilot reviewer existed (Assumption: autopilot went live on 3 Dec 17:59 UTC, per the project notes). They were reviewed by interactive threads, so they say little about the autopilot reviewer. The final W49 draw will include PRs from the autopilot period, and the escape rate that counts for the reviewer is the one on those.
- Pull request numbers and history were rewritten on 4 Dec (go public scrub). Assumption: the PR list above still maps to the merged content. Not yet verified.

## Re-review result

Not yet known. The author of this note is the session that wrote the sampling script, and the task asks for a different session to re-review cold. No re-review was done here.

| PR | Result (pass or escape) | Why |
| --- | --- | --- |
| #2 | Not yet known | |
| #31 | Not yet known | |
| #42 | Not yet known | |
| #67 | Not yet known | |
| #96 | Not yet known | |

Escape rate: Not yet known (0 of 0 reviewed).

## How the re-review should go

A session that did not write or review the PR reads the diff as merged, checks every claim against its pinned source, reads changes to scripts and checks for weakened tests, and records `pass` or `escape` with one line on why. An escape is something wrong that a reviewer pass should have caught. Write the rate as `escapes / reviewed`.
