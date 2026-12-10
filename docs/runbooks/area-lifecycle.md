# Runbook: take a knowledge area from stub to done

The planner copies this checklist when an area activates. It must match the standard steps in `docs/autopilot/planner.md` ("Standard steps of an area: collect, extract, draft, verify (a different session audits), watch, account") and decision `docs/decisions/0012-backlog-depth.md` point 3. If the two ever differ, open an issue. Do not edit the playbook from here.

Not every area needs every step. Prefer the step that keeps the next step fed: if drafts wait for audit, write audit tasks before more drafts.

## Before step 1: activate the area

- Who: planner.
- Input: an `Area:` issue with `status:backlog` (a stub), under an active epic in the work plan (#593). Example stubs: #106, #299.
- Output: the area issue set to `status:in-progress` with a comment that lists the plan and the task issues.
- Check the repo first. Many old items may already be done, so do not write a task for work that exists.
- Start at most `active_areas` areas at a time. Pick by lowest `priority:` label, then lowest number.

## Task issue shape (all steps)

Each task is its own issue, title `Task: <what>`, in the template from `planner.md` "Task template". The first line is `Part of #<area>, epic #<epic number>.` (the words `epic #N` make the task eligible for the autopilot). Labels: `status:ready` or `status:backlog` plus `blocked`, the area's `priority:N` and `area:*`, and `size:S` or `size:M`. Never `size:L`. A task must fit one session and one reviewable PR. No task may list a guardrail path under Touches.

## The six steps

### 1. Collect

- Who: worker.
- Inputs: the area's scope, the source registry, pinned official sources (see `docs/runbooks/` for the add-a-source runbook once it exists, **Not yet known** until then).
- Output: pinned source list for the area: each source with a URL, a commit or retrieval date, and its licence note.
- Issue title pattern: `Task: Collect sources for <area name>`.

### 2. Extract

- Who: worker.
- Inputs: the pinned sources from step 1 and the extractor contract.
- Output: raw facts with a source pin each. Anything the worker did not read stays marked Assumption or Not yet known.
- Issue title pattern: `Task: Extract facts for <area name>`.
- Depends on: step 1.

### 3. Draft

- Who: worker.
- Inputs: the extracted facts from step 2 and the record format (four JSON record types, schema check).
- Output: draft records that pass the validator, with status unverified.
- Issue title pattern: `Task: Draft records for <area name>`.
- Depends on: step 2.

### 4. Verify

- Who: a different session than the one that wrote the draft. Never the author.
- Inputs: the draft records and the audit procedure.
- Output: an audit note per sample, and the record status moved to verified only where the pinned official source was checked and agreed.
- Issue title pattern: `Task: Audit records for <area name>`.
- Depends on: step 3.

### 5. Watch

- Who: worker.
- Inputs: the area's sources and the change collectors.
- Output: the area's sources registered for change watching, with a review date on each record.
- Issue title pattern: `Task: Watch sources for <area name>`.
- Depends on: step 4.

### 6. Account

- Who: planner.
- Inputs: the closed tasks of the area.
- Output: the numbers in the epic updated, the area issue closed, its `status:*` label removed, and the next area activated.
- Issue title pattern: none. The planner does this without a task issue.
- Depends on: all tasks of the area closed.

## Done for an area

All its task issues are closed and the Account step is finished. The meaning of done for an area and for an epic is set by its own task (see the issue list), **Not yet known** here.
