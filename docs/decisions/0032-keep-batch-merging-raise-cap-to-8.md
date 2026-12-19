# 0032: Keep batch merging and raise the cap from 5 to 8

Status: DECIDED on 2026-12-15 (the owner, project card "Keep it, raise cap to 8")
Tier: ask-first (workflow file, a guardrail path, so the owner merges by hand)

## Decision
Batch merging stays on for good (it was a trial under decision 0028), and `batch-max` goes from 5 to 8.

Plain words: up to 8 merges may sit on main without a green main run behind them, instead of 5. Record PRs wait less often for the cap.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| After the trial | Keep, raise cap to 8 | Keep at 5; org plus merge queue; turn off | The trial met its goal, and the cap is now the main remaining delay |
| Cap | 8 | 5, 10 or more | Fewer cap waits, still a small bound on how many merges a bad combination can sit under |

## Reason
Numbers from the trial (13 Dec 22:14Z to 15 Dec 07:00Z, 33 hours, read only, full table in `/mnt/project-files/design/github-org-move-plan-2026-12-13.md`):
- 297 PRs merged, about 9 an hour (before the trial about 4 an hour).
- Mean wait from review pass to merge for bot merges fell from 64.5 to 5.9 minutes, median 0.7 minutes, worst 107 minutes.
- Main CI: 219 green, 2 still running, 0 red, 0 cancelled. No revert or fix-forward found, so no bad combination reached main.
- The cap held back 63 of 289 bot merged PRs at least once. They waited 17.0 minutes on average against 2.9 for the rest. Main CI takes 9 to 14 minutes, so a cap wait costs about one main run.
- The org move and merge queue are not needed for speed on these numbers.

Risk of raising it: a bad combination of record PRs (a cross reference or cycle between records of different PRs) can now sit under up to 8 merges before main CI shows it red, instead of 5. Not yet known how often this happens; none in about 290 merges.

## Revisit
Revisit on: 2026-12-25 (recheck cap waits and red or cancelled main runs), or at once if a bad combination lands on main.

Update 2026-12-18 (the owner, project card "Extend the trial"): the 18 Dec recheck found only 2 cap waits of 59 bot merges and no red main, but record traffic had dropped to 49, 7, 5 and 1 merges a day after 15 Dec, so cap 8 was not tested under load. The cap stays at 8 and the trial is extended to cover a busy week. If main goes red from a combination, go back to cap 5 at once. Decision 0028 stays as the record of the trial (its cap of 5 is replaced by 8 here), and decision 0031 and claude-workspace decision 0014 still apply unchanged.
Undo: set `batch-max` back to 5, or empty `batch-paths`, in `.github/workflows/merge-bot.yml` (a guardrail PR).
