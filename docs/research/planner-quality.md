# Planner quality, first day of the first week

Result note for #335 (epic #279). Counted on 2026-12-04 around 00:55 UTC. Autopilot started on 2026-12-03 around 17:59 UTC, so this covers about 31 hours, not a full week. A second run on or after 2026-12-10 fills in the full first week with the same commands. Counts only, no judgment about any session.

## Short answer

| Measure | Count | How sure |
| --- | --- | --- |
| Tasks the planner created | 0 | From the planner `Status` comments (6 on #99 and #593): 4 say "New tasks: 0", 1 has the field with no number, 1 has no such field. GitHub cannot tell planner issues from other issues, because every session uses one account. |
| Tasks released after a stale claim (`Released after` comment) | 1 | GitHub search over issue comments. Includes the open ones. |
| Tasks handed back after review (`Review feedback at` comment) | 7 | GitHub search over issue comments. Interactive threads can leave the same comment, so the planner's own share is Not yet known. |
| Tasks closed as not planned | 0 | GitHub search (`reason:"not planned"`). |
| Tasks closed with a body split or rewrite | Not yet known | Issue edit history is not reachable through the API calls used here. |
| Issues with an `Autopilot claim by` comment | 77 | GitHub search. Includes claims by interactive threads, not only scheduled workers. |
| Median time from claim to merge of the PR that says `Closes #N` | about 16 minutes (9 tasks, spread 9 to 264 minutes) | Computed, see below. |

Reading it (Assumption, small numbers): nothing shows the planner writing bad tasks yet, because it has written no tasks. The 265 backlog tasks (#287 to #584) were written in interactive sessions on 2026-12-03, so they say nothing about the planner. The first honest measure of planner quality needs a week in which the planner creates tasks itself.

## Commands (a second run reproduces these)

Needs the GitHub command line tool logged in. Replace the dates for another week.

1. Tasks created: read the `New tasks:` field from every planner `Status` comment on #593 (and the older "Planner tick" comments on #99).
   `gh api "repos/Gnuminator/m365/issues/593/comments?per_page=100" --jq '.[]|select(.body|test("^Status"))|.body'`
2. Released after a stale claim:
   `gh api -X GET search/issues -f q='repo:Gnuminator/m365 is:issue "Released after" in:comments' --jq .total_count`
3. Handed back after review:
   `gh api -X GET search/issues -f q='repo:Gnuminator/m365 is:issue "Review feedback at" in:comments' --jq .total_count`
4. Closed as not planned:
   `gh api -X GET search/issues -f q='repo:Gnuminator/m365 is:issue is:closed reason:"not planned"' --jq .total_count`
5. Claimed issues:
   `gh api -X GET search/issues -f q='repo:Gnuminator/m365 is:issue "Autopilot claim by" in:comments' --jq .total_count`
6. Median claim to merge: list the issues closed since the start (`gh api -X GET "repos/Gnuminator/m365/issues?state=closed&since=2026-12-03T17:59:00Z&per_page=100"`, keep the ones that are not pull requests). For each, read its comments and take the time of the first `Autopilot claim by` comment. Take the earliest merged PR whose body contains `Closes #<number>`. The difference in minutes is the time. Take the median. Count only PRs that really say `Closes #N`: a first attempt that counted any PR mentioning the issue gave negative times.

## Claim to merge detail (this run)

Nine closed task issues had both a claim comment and a merged PR with `Closes #N`: #451 (9 minutes), #443 (14), #420 (16), #381 (11), #319 (11), #444 (27), #419 (53), #418 (55) and #270 (264). The long one, #270, had three claim comments and four PRs, so it was a task that was started more than once. Median of the nine: about 16 minutes. These runs include interactive sessions as well as scheduled workers.

## Limits of this note

- One day of data, nine timed tasks. Do not use the median to plan capacity.
- The claim comment is also written by interactive threads, so the claim to merge time mixes two kinds of session.
- Not yet known: how many tasks were bounced back by the independent review (the `Review by ...: not yet` comments on PRs) and how many of those the planner or the worker fixed in one round. Count them on PRs, not issues, in the next run.
- Not yet known: the share of planner written tasks that were later split or rewritten. Needs issue edit history.
