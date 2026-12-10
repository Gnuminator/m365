# Usage ledger

Task #371, area #299, epic #283. Usage cannot be read as a percentage. A session can read its five hour limit status and reset time through `get_session` `rate_limit_info`, but there is no percentage and no weekly figure (Verified earlier, see `docs/autopilot/README.md`). So the ledger records only what a run can see, one line per run, and the sums are made from those lines.

Labels: **Verified**, **Assumption**, **Not yet known**.

## Where it lives

One file per ISO week in `ledger/`, named `YYYY-Www.md` (for example `ledger/2026-W49.md`). Why a folder at the repo root and not under `docs/`: the files are data that grows every week, not documentation. Why Markdown tables and not JSON: a person reads them (**Assumption**, change it if a script ends up reading them more than people do).

## What goes in a file

A heading with the week and the date range, then one table, one line per run, newest last:

| Column | Meaning |
| --- | --- |
| Date | UTC date of the run, `YYYY-MM-DD` |
| Kind | `planner`, `worker`, `reviewer` or `thread` (an interactive thread, not scheduled) |
| Run | Short id: the tick time for a planner (`21:15Z`), the task or PR number for a worker or reviewer (`#385`), a thread name for a thread |
| 5h status | The `rate_limit_info` status word the run read at its start or end: `allowed`, `allowed_warning` or `rejected`. `not read` if the run could not read it. Never a number |
| Done | Tasks and PRs finished, as numbers (`#269 #270`), or `none` |
| Minutes | Wall time from the run report's `started` and `ended` (both from `date -u`), whole minutes. `not known` if absent |

Then a last line `Week totals:` with runs, tasks done and minutes (leave minutes out of the sum where a run says `not known`, and say how many were left out).

## Rules

- One line per run, no free text. Anything that needs words goes in the run report on the task issue, not here.
- No secrets, no tenant ids, no page text. The ledger holds ids, dates and counts only.
- Writing: the planner appends the lines for the runs it saw finish in its tick. Until the planner does that, a person or a thread adds them. **Not yet known**: whether the planner should do it (its playbook `docs/autopilot/planner.md` step 9 would need a line; not changed here).
- The five hour status is a warning level, not a measure. A week with many `allowed_warning` lines is the signal that the limit is close. A `rejected` line is the stop signal workers already follow (`docs/autopilot/stop-rules.md`).
- Warning level for the weekly budget: **Not yet known**. No weekly figure can be read, so the ledger can only show the trend, for example runs and minutes per day, and the first `allowed_warning` or `rejected` of the week.

## Where the numbers come from

Today the only source is the planner's `Status` comment on issue #99 (one per tick), plus the `## Run report` comments that workers and reviewers leave on their task issues (shape in `docs/autopilot/README.md`). A `Status` comment gives the finished tasks and PRs, but not the five hour status and not minutes. So a planner line can fill `Done` and nothing else. That gap is the main finding of the sample below.

## Example

The example file is `ledger/2026-W49.md`, filled from the two `Status` comments on issue #99 that exist on 3 Dec 2026. It is a format check, not a measure of the week.
