# 0029: Bot merges plain new baselines snapshot pins

Status: DECIDED on 2026-12-14 (the owner, project card "A plus B", asked to cut hand merges from page captures)
Tier: ask-first (workflow file, a guardrail path, so the owner merges by hand)

## Decision
The merge bot may merge a PR that adds a new pin file for `Gnuminator/m365-baselines` when code confirms it is a plain new snapshot. The m365 caller pins the bot at claude-workspace 52ab331 (decision 0015) and sets `auto-pin-repos`.

Plain words: a routine new snapshot of the baselines repo no longer needs you. Widening `pathScope` (adding a folder such as purview or graph), a new repo, a changed licence or attribution, or a workflow edit still does.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Pin PRs | Bot merges after a code check | Keep hand merges | 5 of the 14 Dec hand merges were snapshot pins that only differ by commit |
| pathScope | Must equal the union of existing pins | Allow additions | Widening changes what records may cite, so it stays the owner's |
| Check | Code reads the baselines repo through the GitHub API | Reviewer judgement | A check beats trust |

## Reason
Each baselines snapshot is a new pin file, and decision 0009 only let through path additions to an existing pin. Full design and risks: claude-workspace `docs/decisions/0015-bot-merges-baselines-snapshot-pins.md`. Known limit: the check reads at most 40 existing pins and refuses above that, so it needs a follow-up before the pin count gets there.

Undo: empty `auto-pin-repos` in `.github/workflows/merge-bot.yml`.

Revisit on: 2026-12-28.
