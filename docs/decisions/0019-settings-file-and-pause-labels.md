# 0019: Safety lines move to a file, pausing needs no edit by the owner

Status: DECIDED on 2026-12-03 (the owner, 22:41 UTC, in the project thread)
Tier: ask-first (it touches guardrail paths, so the owner hand merges the change)

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread. His words (22:41 UTC, relayed by the coordinator): "I want to remove issue #99, and have another way built." Earlier (22:40 UTC): "I didnt ask as a security measure. I just wanted to avoid having to edit it myself." The design below is ours, written to answer that.

## Decision in one sentence

Issue #99 is retired. The safety lines live in `docs/autopilot/settings.yml` (changed only by a PR the owner merges by hand), and pausing or restarting the autopilot is done with labels on the work plan issue #593, which an agent may set without the owner editing anything.

## Why

Issue #99 was both the safety control and the thing the owner had to edit by hand to pause or restart. The auto mode classifier refused agent edits to it, because it was written as "only the owner edits", and the result was that a restart waited for typed words from him. The wish is a pause and restart that need no edit by him, with the safety lines still protected. A file in a guardrail path protects the lines better than an issue (a hand merged PR leaves a record and a review), and labels give the day to day switch.

## What lives where

| Place | Holds | Who changes it |
| --- | --- | --- |
| `docs/autopilot/settings.yml` (guardrail path) | `autopilot`, `max_workers_limit` (the ceiling, 4), `active_epics` fallback, `active_areas`, `max_active_epics`, `review_queue_limit`, `stale_hours`, `stop_after` | A PR the owner merges by hand |
| Label `workers:N` on #593 | The current worker count, 0 to `max_workers_limit`. `workers:0` pauses new work, reviews keep running. No label means the limit. Several labels: the lowest wins | The autopilot owner thread and the coordinator, when the owner asks |
| Label `autopilot-stop` on #593 | Turns everything off, reviews included | The owner adds it from his phone. No session removes it. Any session may add it as an emergency brake |
| `scripts/autopilot/tick.mjs` | Reads all of the above. Fails closed: a settings file or #593 that can not be read means OFF | Hand merged |

Status comments from the planner move from #99 to #593. The daily brief reads the newest `Status` comment there.

## What the owner can do from a phone

- Stop everything: add the label `autopilot-stop` to #593. Remove it to restart.
- Pause or restart by words: ask any Claude thread, which sets `workers:0` or `workers:4`.
- Change a safety line: a PR that changes `settings.yml`, merged by hand. Slower, deliberately.

## Not yet known and risks

- Not yet known: whether the classifier accepts agents changing the `workers:` labels. The design makes them explicitly agent owned, and this decision records the owner, but the classifier has the last word.
- Risk: anyone who can edit labels on #593 can pause the autopilot, or add `autopilot-stop`. The repo is private, so this is the owner and his sessions. The ceiling can not be raised with a label, only lowered.
- Risk: an unreadable #593 stops everything for that tick (fail closed). Accepted: a quiet tick costs less than a stop switch that is invisible.

## Revisit on

After the first week of use (Saturday 12 Dec 2026): did the labels get used, did anything pause by accident.
