# 0029: Bot merges plain new baselines snapshot pins

Status: DECIDED on 2026-12-14 (the owner, project card "A plus B", asked to cut hand merges from page captures)
Tier: ask-first (workflow file, a guardrail path, so the owner merges by hand)

## Decision
The merge bot may merge a PR that adds a new pin file for `Gnuminator/m365-baselines` when code confirms it is a plain new snapshot. The m365 caller pins the bot at claude-workspace c9e5e9c (decisions 0015 and its ceiling follow-up) and sets `auto-pin-repos`.

Plain words: a routine new snapshot of the baselines repo no longer needs you. Widening `pathScope` (adding a folder such as purview or graph), a new repo, a changed licence or attribution, or a workflow edit still does.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Pin PRs | Bot merges after a code check | Keep hand merges | 5 of the 14 Dec hand merges were snapshot pins that only differ by commit |
| pathScope | Must equal the union of existing pins | Allow additions | Widening changes what records may cite, so it stays the owner's |
| Check | Code reads the baselines repo through the GitHub API | Reviewer judgement | A check beats trust |

## Reason
Each baselines snapshot is a new pin file, and decision 0009 only let through path additions to an existing pin. Full design and risks: claude-workspace `docs/decisions/0015-bot-merges-baselines-snapshot-pins.md`. Known limits: the check reads at most 300 existing pins of the repo and refuses above that, and it compares the new commit only against the 10 pins with the latest `retrieved` date, so with more than 10 pins on one day the compared set is arbitrary (worst case a rollback to an older baselines commit). Follow-up planned: compare against every pin from the latest two dates.

Undo: empty `auto-pin-repos` in `.github/workflows/merge-bot.yml`.

Revisit on: 2026-12-28.
