# Merge bot on a busy day (3 Dec 2026)

Task #326, area #288, epic #278. Fundamentals item 3 said "not yet known how the merge bot behaves with many PRs at once". 3 Dec 2026 was the first day with five or more PRs open at the same time, so this is the note.

Labels: **Known** (counted from the GitHub API), **Assumption** (believed, not checked), **Not yet known**.

## What was counted

- **Known:** the 86 PRs in `Gnuminator/m365` that were merged after 17:00 UTC on 3 Dec 2026 (the first bot merges in the data are at 17h UTC, the go-live time itself is Not yet known). They come from the 100 most recently updated closed PRs, read with `gh api repos/Gnuminator/m365/pulls?state=closed`. The newest of them merged at 23:46 UTC.
- **Known:** for each PR, the time of its first `ready-to-merge` label event (`issues/N/events`), the merge time, and every bot comment that starts with `<!-- merge-bot -->` (`issues/N/comments`).
- **Known:** 63 of the 86 had the `ready-to-merge` label. The other 23 were merged without it (PRs 44, 225, 274, 276, 277, 468, 586, 591, 604, 606, 607, 609, 610, 611, 613, 621, 637, 640, 645, 657, 660, 661, 676). **Assumption:** most of these are guardrail PRs that the owner hand merges, plus a few from before the label rule. I did not check each one.
- **Peak load, Known:** 22 of these PRs were open at the same time at 21:17 UTC. Merges per hour (UTC): 17h 8, 18h 2, 19h 10, 20h 9, 21h 21, 22h 25, 23h 11.

## Time from label to merge

Time is measured from the first `ready-to-merge` label to the merge. A PR that was labelled again after a stale review is counted from its first label, so those numbers are an upper bound.

| Measure | Value |
| --- | --- |
| PRs with the label | 63 |
| Median minutes | 1 |
| Mean minutes | 12 |
| Merged within 2 minutes | 36 |
| Merged within 10 minutes | 42 |
| Slowest | 55 minutes (PR 630) |

The ten slowest, all on the evening of 3 Dec: PR 630 (55 min, 12 refusals), 628 (54, 13), 626 (53, 13), 612 (44, 8), 641 (44, 6), 639 (41, 6), 643 (40, 3), 635 (38, 9), 638 (33, 3), 617 (31, 13). PRs 626, 628, 630 and 635 to 643 were labelled between 21:24 and 21:38 UTC and merged between 22:02 and 22:19 UTC.

## What the bot refused, and why

A "refusal" is a bot comment that starts with `Not merged yet`. The bot writes one at every check, so the counts are checks, not separate problems. 28 of the 63 labelled PRs were refused at least once, 174 refusal comments in total.

| Reason in the comment | PRs |
| --- | --- |
| Branch behind `main`, review must be repeated for the new sha | 27 |
| No `Review by ... pass at <head sha>` comment yet (a review of an older commit does not count) | 27 |
| Merges paused: latest `ci.yml` run on `main` failed (red main freeze) | 8 (PRs 626, 628, 630, 635, 638, 639, 641, 643) |
| CI still running on the PR | 6 |
| No CI check reported on the commit yet | 4 |
| Waiting for the `ci.yml` run still going on `main` | 4 |

The counts add up to more than 28 because one PR can be refused for several reasons over time.

## Anomalies

1. **Stale review after an update.** **Known:** 27 PRs got a "no review at this sha" refusal. The pattern in PR 271 is typical: refused as behind main, branch updated, new head sha, bot waits for a fresh `Review by ... pass at <new sha>`. This is the rule working as designed, and it is where most of the waiting time went.
2. **Behind-main loop.** **Known:** PR 633 was refused as behind main again and again from 21:25 to 21:40 UTC, from 12 up to 35 commits behind, because every merge added commits faster than it could be reviewed again. Its pass was reposted on one line at 21:38 and the bot merged it at 21:55 UTC through the "behind but no file overlap" path (decision 0017): it was 57 commits behind and none of the 31 files changed on main overlapped it. PR 627 went the same way at 21:48 UTC. **Assumption:** this is the "first clash" project memory mentions, I did not check what clashed.
3. **Red main freeze held.** **Known:** 8 PRs were held by the freeze, and all eight merged later (53 to 55 minutes for 626, 628, 630). **Assumption:** the freeze was worth it, since I did not check what main looked like during it.
4. **Cancelled runs look like failures.** **Known:** of the last 100 `Merge bot` runs, 82 were skipped, 10 succeeded, 5 were cancelled and 3 were still running. A cancelled run shows as a red X in the UI. PR 640 fixes the count.
5. **Hand merges bypass the label.** **Known:** 23 merged PRs never had the label, so the bot's numbers describe only about three quarters of the day's merges.
6. **Cost.** **Known** from `docs/research/actions-minutes.md`: the day used 643 of the 2000 free private minutes.

## Recommendation

**Keep** the bot as it is, including option A (merge while behind when no changed file overlaps) and the red main freeze. Median wait of 1 minute and 42 of 63 PRs merged within 10 minutes is good for a day with 22 PRs open. The slow cases came from the behind-main loop and the freeze, and option A and the freeze address those.

**Not yet known:** whether refusals for "behind main" dropped after option A went live, because I did not find the exact time it went live. Measure again on the next day with five or more PRs open and compare the share of PRs refused for being behind.
