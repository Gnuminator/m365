# 0025: A temporary Actions minutes cap until the repos are public

Status: DECIDED on 2026-12-05 (the owner, tapped "B plus light cap" on a decision card)
Tier: ask-first

## Settled on 2026-12-13 (the owner, decision cards "Remove the cap", then "Keep private, cap only there")

The cap is removed where the repos are public: m365, claude-workspace and m365-baselines (checked on 13 Dec 2026, all three are public). In m365 the two settings lines are gone and the foundations check no longer has a minutes cap claim.

One repo is still private and still runs CI: `m365-board`. The owner chose to keep it private, so the cap stays there, in that repo's own copy of the settings file and scripts. This repo's cap code (`scripts/autopilot/minutes-cap.mjs` and its lines in `tick.mjs`) stays in place but switched off: with both settings lines missing, "no cap" is the designed behaviour. The autopilot has been off since 4 Dec 2026, so nothing reads it. Deleting that code belongs with removing the whole autopilot, a separate guardrail PR.

Not yet known: whether `m365-board` still needs the cap now that the autopilot is off. Its only CI use is the merge bot and preflight.

## Decision
While the repos are private, the autopilot starts no new work once 80 percent of the 2,000 monthly Actions minutes are used. Plain words: before the free minutes run out, the system stops taking on new tasks, so the merge bot and CI keep working until the month ends.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| How to protect the minutes | A light cap at 80 percent, removed when public | No cap, watch by hand | Roughly 1,100 to 1,300 of 2,000 minutes were used by 5 Dec (counts disagree). At that pace a stopped merge bot is likely before month end. |
| Where the cap acts | Workers get no slots, the planner promotes nothing and opens no area | Also stop reviews and merges | Reviews and merges finish work already paid for. |
| Which minutes count | m365 plus claude-workspace, estimate from the Actions API | m365 only | The allowance is shared by the account's private repos (Assumption). |
| Number unreadable | Cap counts as reached | Ignore the cap | Every other safety line fails closed. |

## Reason
The count comes from `scripts/board/actions-minutes.mjs`, which rounds each job up to whole minutes. It is an estimate and was never compared with the billing page (Not yet known). Recounting the month took about 4 minutes, so the planner keeps a running count in issue #745 and each tick only counts the runs created since (measured: a tick takes 17 s with the cache, 16 s with the cap off). Runs younger than 30 minutes are counted on the next tick, so the count lags a little. Anyone who can edit the issue can change the count: this is a soft cap, not a security control. Known small undercounts, accepted: a job still running 30 minutes after its run was created, and a re-run added after counting, are never recounted. If the second repo (claude-workspace) cannot be read and has no cached count, it counts 0 and a CONTROL PROBLEM line says so, instead of blocking all work. If the cache issue cannot be read, every tick recounts the whole month (about 4 minutes) until it can. The cap can overshoot by the cost of the 30 minute window, so 80 percent is not a hard limit. Not yet known: what GitHub does when the allowance is spent.

## What this does not decide
- Cutting the minutes the merge bot and CI cost (separate work).
- When the repos go public (the owner's own go).

## Revisit on:
The day the repos are public. Then delete the two lines in `docs/autopilot/settings.yml`, `scripts/autopilot/minutes-cap.mjs`, its lines in `tick.mjs`, and the cap lines in the playbooks.
