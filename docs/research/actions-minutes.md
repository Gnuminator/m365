# Research: Actions minutes used this month

Task #370, area #299, epic #283. First reading taken 3 December 2026, 22:30 UTC, with `scripts/board/actions-minutes.mjs`.

Labels: **Measured** (computed from run data), **Assumption**, **Not yet known**.

## Result

**Measured.** 643 minutes of the 2,000 minutes a month used so far in December 2026 (32.2 percent), in 864 runs and 864 jobs. All of it came after the first run at 13:36 UTC on 3 December, so about nine hours.

| Workflow | Runs | Jobs | Minutes |
| --- | --- | --- | --- |
| Merge bot | 607 | 607 | 384 |
| CI | 254 | 254 | 255 |
| Branch cleanup | 2 | 2 | 2 |
| s1-clone-test | 1 | 1 | 2 |
| Total | 864 | 864 | 643 |

Runner label seen: `ubuntu-latest` only. No job was still running at the time.

The old estimate in the task (about 170 minutes) is out of date by a factor of about four.

## What it means

At the average so far, about 70 minutes an hour (**Assumption**: the load was even across the nine hours, it was not, 761 of the 864 runs started after 17:00 UTC when the autopilot started), the remaining 1,357 minutes last about 19 hours. That would be around Friday afternoon UTC, not the end of the month. Two things drive it: the merge bot runs on every comment, review and CI event, so every PR costs many short runs, and CI runs on every push.

Not yet known: what GitHub does when the allowance is spent (runs refused, or a spending limit applies), because that decides whether the merge bot and CI stop. Not yet known: whether other repos on the same account share the allowance.

Options for the owner, with a recommendation:

1. **Cut the cost of the merge bot** (recommended). Of its 607 runs this month, 260 succeeded, 127 were cancelled and 220 were skipped (**Measured**, run conclusions from the API). Skipped runs cost nothing, but the other 387 each cost at least a whole minute even when they ran for a few seconds. Fewer triggers (not on every comment) or one run per PR at a time would cut it. This changes `.github/workflows/`, a guardrail path, so the owner merges it.
2. Reduce CI runs: run on pushes to PR branches only, not on every merge into main as well. Same guardrail path.
3. Make the repo public. Public repos get free Actions minutes. That is a launch decision (licence work is not done, see decision on licence in #566), so not now.
4. Do nothing and watch. Risk: the merge bot stops mid week.

## How it was computed

The query, so it can be repeated:

```
GET repos/Gnuminator/m365/actions/runs?created=>=2026-12-01T00:00:00Z&per_page=100
GET repos/Gnuminator/m365/actions/runs/<id>/jobs?filter=all&per_page=100     (one call per run)
```

Run `node scripts/board/actions-minutes.mjs --month 2026-12`. It took about 90 seconds for 864 runs.

For each job the script takes `completed_at` minus `started_at` and rounds up to a whole minute, then sums by workflow name.

## Does this match billing?

**Not verified.** The number is an estimate. The reasons it may differ from what GitHub bills:

- GitHub bills each job in whole minutes, rounded up. The script does the same. A job that never got a runner (skipped) has no start time and counts 0 here, which is also what is billed (**Assumption**).
- Linux runners count 1 minute per minute. macOS and Windows have multipliers, but only Linux was seen.
- Cancelled jobs are billed for the time they ran, and the script counts them the same way.
- The per run `timing` endpoint has a billable field, but it showed 0 for every run checked on 3 December although the repo is private. So it is not used. Why is **Not yet known** (billing data may lag).
- The real figure is on the account billing page (Settings, Billing, Usage). Reading it needs the owner's login, so it was not read. Comparing the two is a cheap check for whoever has access.
