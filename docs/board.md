# The board

The labels and the way agents pick up work are shared across projects: see `docs/board.md` in Gnuminator/claude-workspace (copied below so this repo works on its own; the shared one wins if they differ).

Status for this project lives in GitHub Issues. This is the single place to see what is done, what is next, and what needs the owner. See section 4 of the shared operating model for why.

## Status labels

Every open issue carries exactly one status label, except issues labelled `idea`, which carry none on purpose until they are promoted. The lint also skips the planner's `Autopilot work plan` issue, which the planner owns. Flags can be added on top. `node scripts/board/lint.mjs` checks this and the other shape rules.

Status (exactly one):

| Label | Meaning |
| --- | --- |
| `status:backlog` | Not ready: missing detail or waiting on something |
| `status:ready` | Clear goal and done criteria. Any free agent may claim it. Only the coordinator or planner moves an item to ready, so do not promote items yourself |
| `status:in-progress` | Claimed. An assignee or a draft PR exists |
| `status:in-review` | PR open, waiting for independent review and checks |

Flags (added on top of a status):

| Label | Meaning |
| --- | --- |
| `needs-owner` | Only the owner can decide or do this. Always has a recommendation in the issue |
| `blocked` | Waiting on another issue, named under "Depends on" |

Done means the issue is closed, normally by a merged PR that says `Closes #N`.

Other labels: `area:*` (rooms, engine, platform, content, process, hosting), `size:S|M|L`, `priority:0` to `priority:3` (0 first).

## How an agent picks up work

1. List ready items that are not blocked: `gh issue list --label status:ready --search "-label:blocked" --limit 100 --json number,title,labels`.
2. Take the one with the lowest `priority:N` label (the list is not sorted for you).
3. Claim it: assign yourself and swap `status:ready` for `status:in-progress`.
4. Open a draft PR early that says `Closes #N`. Swap to `status:in-review` when marked ready.
5. A claim with no commits and no PR activity for 24 hours is stale. The planner releases it back to `status:ready`.
6. Never invent work. If something is missing, open an issue as `status:backlog`.

## How the owner reads it

- Your move: the issues labelled `needs-owner`.
- What is in flight: `status:in-progress` and `status:in-review`.
- A visual board is optional. See issue #28 about creating a Project view.

## Closing areas and epics

Areas and epics carry a `Done when` line. This rule makes sure someone checks it. It uses the Account step in `docs/autopilot/planner.md` (section on active areas).

1. An area is closed by the planner when every task under it is closed. The planner runs the Account step first: update the numbers in the parent epic.
2. An epic is closed by the planner when every area under it is closed and the epic's `Done when` line holds. If it does not hold, open a new area for the gap instead of closing.
3. Interactive sessions and the owner may also close one, using the same steps. Closing never skips the evidence below.
4. When you close an area or epic, remove its `status:*` label, so closed issues do not look in progress.
5. Anything not yet checked in the evidence is marked Not yet known, never silently dropped.
6. The owner can reopen any closed area or epic. A reopened one goes back to `status:backlog`.

Closing comment template:

```
## Closed: <area or epic>
Done when: <paste the line>
Evidence: <PR or issue links, one per child, plus the check that proves each part>
Account step: <numbers updated in the parent epic, or: not needed>
Not yet known: <open points, or: none>
```

## Limits

GitHub Projects (the drag and drop board) could not be created from the agent sessions so far (to verify), so this label based board is the working version. It does the same job and a Project view can sit on top later without changing anything here.
