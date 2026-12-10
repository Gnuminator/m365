# 0008: Autopilot, unattended scheduled runs

Status: DECIDED by the owner on 2026-12-03.

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread. The ask (3 Dec 2026): get the autonomous run going, so it can run unattended. The settings below (2 workers, the Learn connector off, the 3 hour stale rule) were chosen by us to fit that, and are recorded here so the owner can change them.

## Decision in one sentence

A planner, two workers and a reviewer run as scheduled tasks every 2 hours, controlled by issue #99, until Saturday 5 Dec 06:00 UTC+1.

## What runs

- Design and reasons: claude-workspace `docs/unattended-operation.md` (PR 5, proposed rule changes).
- Playbooks: `docs/autopilot/`. Snapshot script: `scripts/autopilot/tick.mjs`.
- Settings: issue #99, edited by the owner only. Tonight: `max_workers: 2`, stop at 2026-12-05T06:00+01:00.

## Choices made and why

| Choice | Why |
| --- | --- |
| 2 workers tonight, planner may recommend 4 on Friday morning | We have not seen what a usage limit does to a running session. Two workers show it at half the cost of being wrong |
| Planner, worker and reviewer are separate scheduled tasks | The author must not review its own work, and the reviewer needs the strongest model |
| Housekeeping (stale claims, status line) is done by the planner, not a GitHub Action | A workflow change is ask-first and would need the owner's click tonight. A later PR can move it into an Action that keeps running when the Claude limit is hit |
| Learn MCP connector off for scheduled runs | Connectors need his OK per task (D5). Repo sources and public pages suffice for slice 1 |
| Stale claim after 3 hours, not 24 | Overnight, a stopped session must not hold a task for a day. The shared rule change is in claude-workspace PR 5 and is waiting for the owner's merge |

## Alternatives considered

Full speed tonight (advised against, see the design), fixed long session per area (a session cannot run for hours), a custom board (not now).

## Update 3 Dec 2026, evening

What actually runs now: the planner, 4 workers and the reviewer each run hourly (not every 2 hours, and 4 workers, not 2). The owner raised `max_workers` and `active_areas` to 4 in #99 after the first runs went through the pipeline cleanly. A reviewed "not yet" now goes straight back to `status:ready` with a `Review feedback at` comment, so the next hourly worker fixes it. The planner posts one `Status` comment per tick and the coordinator sends the single daily brief at 09:10 UTC+1. The table above is left as first written, so the change of mind stays visible.

## Not yet known

Whether scheduled runs start in this project, what a session does when the limit hits, whether `get_session` shows `rate_limit_info` inside scheduled sessions, how many scheduled tasks are allowed, and the real length of an S and M task. The first night answers these and the notes go into `docs/autopilot/README.md`.
