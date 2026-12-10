# Autopilot lessons note, first 14 hours

Result note for #328 (epic #278, area #288). Written 2026-12-04 around 08:30 UTC. Only about 14 hours of autopilot runs exist (live since 2026-12-03 17:59 UTC), not a week, so this is an early note. Everything not read from a source is marked Assumption or Not yet known.

## Numbers

| Item | Number | Source |
| --- | --- | --- |
| PRs merged on 3 Dec (UTC), all work, not only autopilot | 103 | GitHub search, merged PRs on that date |
| PRs merged on 4 Dec until 08:30Z | 48 | same search |
| Of the 151 merged since 3 Dec, carrying the label `ready-to-merge` | 114 | same search with the label filter |
| Tasks released as stale | 0 | every planner `Status` comment on #593 says "Stale released: none" or 0 |
| Limit hits that cut a worker off | none observed | `docs/research/autopilot-limit-hit.md` |
| Weekly limit reading | `allowed_warning` from 02:15Z on 4 Dec | Status comments on #593 |
| Open `needs-owner` issues | 10 | issue search at 08:30Z |
| Open issues labelled `status:in-progress` | 17 | issue search at 08:30Z, includes 9 interactive claims |

Caveat: the 151 includes PRs merged by interactive threads before autopilot started. Assumption: the share that came from autopilot workers is not separable from these counts. Not yet known: exact PRs per hour for workers alone.

## What hurt

1. **Workers idled from about 02:00Z to 08:15Z.** Cause (per the 08:17Z Status comment and the fix in PR 727; the full diagnosis is in the idle lanes proposal, not yet in this repo): merged PRs did not close their `Closes #N` issues when the merge bot merged them, so areas never freed a slot; PC only tasks (#412, #416) looked like ready work; nothing swapped stalled areas. Source: Status comments at 02:15Z to 07:15Z on #593.
2. **Review queue spiked to 12** at 01:16Z against a limit of 6, so the planner promoted nothing (Status at 01:16Z). It cleared to 0 by 03:16Z.
3. **Subfolder tests never ran in preflight or CI** (risk from the run report on #453, decision card #669). Found by a worker, which is the system working.
4. **Roadmap feed dates are stale** (#485), so a source meant for freshness checks is unreliable.

## Reviewer escapes, decisions, stale tasks

- Reviewer escapes: Not yet known. No audit of merged PRs against the review checklist has been done.
- Decisions that reached the owner: 10 open `needs-owner` issues at 08:30Z, among them #669 (preflight glob), #625 (Windows tests), #411 (weekly pin check workflow). Which of the 10 came from autopilot runs: Not yet known.
- Stale tasks: none released, so the 3 hour rule is untested.

## Proposed changes to the operating model

Each is a separate issue, not an edit here. All are Proposed.

1. Proposed: a standing "idle check" in the planner Status so a stuck board is seen in the first hour, not at 07:00Z. Already built in PR 727 (needs the owner's hand merge).
2. Proposed: audit a sample of bot merged PRs against `docs/review-checklist.md` to count reviewer escapes, before trusting the number "114 reviewed and merged".
3. Proposed: record PRs per hour for autopilot workers only (needs a label or branch prefix to separate them from interactive threads).
