# 0012: Backlog depth, tasks written ahead for the groundwork

Status: DECIDED autonomously on 2026-12-03 (tell-after tier), at the owner's request. The owner can say "undo". It changes one rule in decision 0009.

## Why

The owner read the backlog on 3 Dec evening and said it was "very surface level". He was right. Decision 0009 chose epics plus area stubs with tasks written just in time, and that left almost no concrete task issues. He asked for everything except the first slice (epic #83) to be split into epics, areas and one-PR tasks before building starts.

## Decision

1. **Groundwork and platform epics get concrete tasks now.** Each task follows the planner template (goal, inputs, output, done when, out of scope, touches, depends on, verification). Tasks with no open dependency and a full spec are `status:ready`. Tasks that wait on something are `status:backlog` plus `blocked`, with the dependency written as an issue number.
2. **Sketch tasks are allowed in later epics.** Where a task is far from being picked up, it has a goal, output and done when but its Inputs and Touches say "the planner fills this in". The planner completes them before promoting one to ready. This avoids fake precision.
3. **Knowledge service epics (E2 to E12) get one scoping task each**, not one task per area. The scoping note says what sources really exist, which area stubs to merge, split or drop, and the order. After that, the planner writes the six standard lifecycle steps (collect, extract, draft, verify, watch, account) for the first area in each epic from the note.
4. **Open decisions are tasks.** Where an area cannot be split because a choice is open, the choice is its own task, labelled `needs-owner` only when it has no open dependency and priority 0 or 1. Every such task carries a recommendation and a default.
5. **New epics for gaps found in the review** (A1, A2 and A4 had no epic; A27 to A32 are new areas). See `docs/design/backlog-map.md`.

## Objection raised

Writing the six lifecycle tasks for every one of the roughly 130 knowledge area stubs would create about 780 near identical issues. That would be noise: the sources for most areas are not checked yet (E5 to E7, E9), the extractors do not exist, and the autopilot caps ready tasks at 12 so the extra issues would only be read, not worked. A scoping task per epic gives the same depth where it can be real. If the owner still wants all of them, the lifecycle runbook (task ob2) can generate them mechanically in one batch later.

## Cuts proposed and overruled

The backlog review proposed folding Windows client into E3, dropping Windows Server, delaying Copilot and keeping Purview lookup only. The owner chose "Keep everything" on 3 Dec. Windows client and server (epic #264), Copilot (epic #260) and Purview (epic #246) all stay as their own epics, unchanged. Order and priority are still set by each epic's scoping task and the control issue, not by dropping epics.

Revisit on: after the scoping tasks for E9, E11 and E12 are merged, or the first full autopilot week, whichever is first.

## What this does not decide

- Which epics the autopilot may work on. This was control issue #99 (`active_epics`) and moved to a planner owned work plan issue on 3 Dec 2026 (decision 0013).
- Whether any individual knowledge area is worth doing. The scoping notes may still recommend merging or dropping an area stub, but no epic is dropped (see above).
- The numbers of tasks per area. Sizes are still guesses until a few tasks have been merged (**Not yet known**).

## Review date

After the first full autopilot week, compare how many ready tasks the workers actually finished against how many were written, and how many tasks needed rework (task ap9).
