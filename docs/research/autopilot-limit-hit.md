# What a usage limit hit does to a running worker

Result note for #327 (epic #279). Checked on 2026-12-04, around 00:30 UTC.

## Short answer

**Not observed yet.** No worker was found that was cut off by a usage limit while running. So we do not know whether a limit hit loses work, leaves a claim behind, or ends cleanly. This stays Not yet known until a real case turns up.

## What was checked

- The status comments on #99 (the planner's per tick `Status` lines). None reports a worker lost to a limit. The 21:15Z comment says four workers were free and no autopilot task was running.
- Issues carrying `status:in-progress` at the time of checking: 20 open issues were returned by the label query, which includes interactive threads as well as autopilot claims. None of the comments read for this note describes a claim left behind by a limit. Assumption: this was not an exhaustive read of all 20.
- The work plan issue #593: no limit related comment.

## The nearest thing that did happen (not a limit hit)

PR 613 (merged 2026-12-03 20:31Z) records a different problem. From about 19:50Z on 3 December no worker or reviewer claimed anything. The weekly status was `allowed_warning` (weekly use at 77 percent according to that PR, a figure taken from a worker session's event data, not re-checked here). The old stop rule ended any run whose status was not exactly `allowed`, so each run ended after about 50 seconds with 29 eligible ready tasks waiting.

That is a stop rule ending runs early on a warning. It is not a session cut off mid task by a limit, so it answers nothing about lost work. The fix (treat `allowed_warning` as allowed, stop on `rejected`) now means that the first real limit hit will happen to a running worker, and that is the moment worth recording.

## What to record when it happens

When a worker is found cut off, add a section here with:

1. The session link, task number and time.
2. The state of the branch (last commit time, whether `handover/<n>.md` was current).
3. The state of the task issue (labels, assignee, claim comment, last heartbeat).
4. Whether the stale claim rule (3 hours) released the task, and when.
5. Whether the next worker resumed from the branch.

## Open questions

- Not yet known: whether a session that hits the five hour or weekly limit ends cleanly, is killed, or just stops answering.
- Not yet known: whether uncommitted work is lost. Workers push at every step (worker playbook, Work step 4), so the expected loss is at most one step. That is a design expectation, not an observation.
