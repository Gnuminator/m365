# 0015: Source pins say whether the source is still live

Status: DECIDED autonomously on 2026-12-03 (tell-after tier) by an autopilot worker, task #270, part of #105 and epic #104. The owner can say "undo".

## Decision
Every source pin carries two new required fields: `status` (`live`, `closed-to-contributions` or `retired`) and `lastSeenLive` (a date). The validator rejects a pin that lacks either, and rejects a `lastSeenLive` earlier than `retrieved`.

In plain words: a pin now says whether Microsoft still keeps the repo open, and the last day we saw it publicly. Microsoft is retiring several docs repos, so we need to know which of our sources can still be checked for updates and which exist only as our own copy.

## Choices inside the decision

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Missing fields | Reject | Default to `live` | A default would say "live" about a repo nobody checked. That is a wrong claim, and wrong claims are the worst failure here. With only six pins, filling them in costs nothing |
| `lastSeenLive` required for retired pins too | Yes | Only for live ones | For a retired repo it is the date after which our copy is the only copy, which is the useful fact |
| Schema version | Stay on `source-pin/1` | Bump to `/2` | No record outside this repo reads pins yet, and all six pins are updated in the same change. Assumption: nothing else consumes the schema |
| Evidence | Free text in `notes` | A separate evidence field | Keeps the schema small. The weekly check task (#106) may want a structured field and can add it |

## Values given to the existing pins
- entra-docs: `closed-to-contributions`. This is Reported from news about Microsoft's 29 Oct 2026 announcement, not read by us from a Microsoft page (Not yet known whether the page itself says so). It still cloned publicly on 3 Dec 2026, so `lastSeenLive` is 2026-12-03.
- The two Graph data repos and the three sample pins: `live`, last seen 2026-12-03. Samples are placeholders, so their value carries no meaning.

## What this does not decide
- How the field is kept current. The weekly check is #106.
- What the site shows readers for a retired source. Not yet built.
