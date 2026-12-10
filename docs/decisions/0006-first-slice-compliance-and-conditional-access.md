# 0006: First slice of the knowledge base

Status: DECIDED by the owner on 2026-12-03. His words: "Go ahead and start with the first slice."

## Decision
The first slice of the knowledge base is device compliance plus Conditional Access, then broad endpoint management (Intune, Defender for Endpoint) as slice 2.

In plain words: we start where the sources work. The Entra docs repo and the Graph metadata can be cloned and read in bulk. The Intune and Defender docs repos could not (spike S1, `docs/research/s1-clone-test.md`). Compliance and Conditional Access still sit inside the topics the owner listed (device configuration, compliance, endpoint security policies, Conditional Access integration) and connect identity to endpoint management.

## Choices inside the decision

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| First slice | Device compliance plus Conditional Access | Broad endpoint management first | A working bulk source exists. Intune specific detail comes from lookups, community sources and tenant tests with stricter trust labels |
| Order after | Broad endpoint management is slice 2 | Identity only | Keeps the owner's original endpoint goal in view |

## What this does not decide
- Whether the Intune and Defender docs repos are really private. The owner's logged out check (issue #69) is still open and only changes how slice 2 is sourced.
- Where the private text snapshot lives (issue #81) and the overnight design answers D1 to D5 (issue #72). Neither is needed to start the slice.
- The build list. It follows `docs/design/fundamentals-ready.md` section 8.

## Effect on other docs
`docs/design/fundamentals-ready.md` item 1.5 and section 7 are now Done. The fundamentals map section 3.0 and the vision doc point here.
