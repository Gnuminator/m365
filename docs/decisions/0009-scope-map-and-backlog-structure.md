# 0009: Scope map and backlog structure

Status: DECIDED autonomously on 2026-12-03 (tell-after tier), at the owner's request to scope the whole project and split it into backlog items. The owner can say "undo".

## Decision
The whole project is described in one page, `docs/design/scope.md`: 26 areas (A1 to A26) in five phases, and 12 knowledge service epics (E1 to E12). The backlog follows it: one epic per area or service, area stubs under each, tasks written just in time. The first slice (epic #83) and the autopilot work (#70s, #99) are not duplicated, they are linked.

In plain words: one map, one epic per box on it, small stubs under the epics, and nobody writes detailed tasks until a planner needs them.

## Choices inside the decision

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Detail level | Epics and area stubs only | Full task lists now | Sources change fast and the retiring docs repos move the order. Tasks written early go stale |
| Knowledge service order | Entra, PowerShell and Azure before Intune and Defender | Endpoint first | Sources that work come first (decision 0006 reasoning) |
| Ideas beyond the map | Parked in `docs/vision.md` with an honest view | Added to the backlog | The owner likes "more", but unscoped ideas should not look scheduled |

## What this does not decide
- The size of any stub. Every stub is `size:M` until a first task measures it (**Not yet known**).
- Whether any phase 5 item happens. Site, hosting and launch need the owner's yes.
- The overnight design (decision 0008).
