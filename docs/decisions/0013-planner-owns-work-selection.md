# 0013: The planner chooses the work, the owner keeps the safety controls

Status: DECIDED by the owner on 2026-12-03.

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread. His words (19:52 UTC, relayed by the coordinator): "I shouldnt have to decide what to work on manually. If I was on my phone that would be frustratingly annoying. Whats the fix?" The design below is ours, written to answer that.

## Decision in one sentence

Which epics the autopilot works on is chosen by the planner, in the issue "Autopilot work plan"; issue #99 keeps only the safety controls that only the owner edits.

## Why

Choosing epics was a line in #99 that only the owner could edit, so every time the planner wanted to move on, a person had to edit an issue, which is a poor fit for a phone. Choosing work is the planner's job. Stopping, speed and limits are the owner's.

## What lives where

| Place | Holds | Who edits |
| --- | --- | --- |
| Issue #99 | `autopilot` on or off, `max_workers`, `stop_after`, `review_queue_limit`, `stale_hours`, the cap `max_active_epics` (default 6) and the cap `active_areas` | Only the owner |
| Issue "Autopilot work plan" (#593) | `active_epics` and `active_areas` (the planner's picks) | The planner |
| `scripts/autopilot/tick.mjs` (guardrail, hand merged) | The hard rules: the cap, the never list (Play #161 and Tools #158), the vetoing labels (`needs-owner`, `hold`, `area:rooms`), and the epic ranking | Only the owner merges changes |

## How the planner picks

By the ranking the snapshot prints: groundwork before knowledge building, then the `priority:` label, then the lowest number. It keeps the plan while its epics have work and swaps one out only when it is finished or stuck. It reports every change in the `Status` comment. Full rule: `docs/autopilot/planner.md`, "Choosing epics". Assumption: an epic whose title starts "Epic: Knowledge," or that is #70 or #83 counts as knowledge building.

## What the owner can still do, from a phone

- Veto an epic: add the label `hold` to it. The planner can not pick it and the snapshot rejects it if it is already in the plan.
- Stop everything: set `autopilot: off` in #99. Nothing in the work plan can turn it back on.
- Decide a question: decision cards reach the planner through the coordinator, as a label or a plan edit.
- Still edit #99 `active_epics` himself: that line is now only the fallback when the work plan issue can not be read.

## Seeding

The plan starts as the six epics the owner chose on 3 Dec 2026: 119, 104, 278, 284, 178 and 283. He also saved the same six in #99, so the fallback matches.

## What this gives up, said plainly

- The planner session reads untrusted text (run reports, issue bodies). A hostile text could try to steer its picks. The damage is bounded by the hard rules in the snapshot script: at most 6 epics, never Play or Tools, never `needs-owner`, `hold` or `area:rooms`, and the plan can not switch the autopilot on or raise workers. The worst case is that the planner works on a low priority epic, which `hold` or `autopilot: off` stops.
- The work plan issue is edited with the same GitHub login as everything else, so GitHub can not stop another session editing it. The guard is the playbook plus the hard rules, not permissions.
- `.claude/` hooks and permission rules are not applied in cloud threads, so nothing here relies on one.

## Not yet known

- Whether the ranking picks well. After the first day, read the `Status` comments and compare.
- The text in #99 still describes `active_epics` as the owner's line. Only the owner edits #99, so it is left for him to update (one line).
