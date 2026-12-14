# 0031: Pin PRs batch with records in the merge bot

Status: DECIDED on 2026-12-14 (the owner, project card "option B" after the live proof of decision 0029 stalled)
Tier: ask-first (workflow file, a guardrail path, so the owner merges by hand)

## Decision
`batch-paths` in the m365 merge bot caller now lists `content/kb/pins/` and `NOTICE` next to `content/kb/knowledge/`. A PR whose every file is under one of these is batchable (decision 0028 and claude-workspace decision 0014): it does not wait for the main run after each merge, at most 5 merges may sit on main without a green run behind them.

Plain words: a new baselines snapshot pin (a pin file plus a NOTICE line) now merges like a record PR, even while the record lanes keep committing to main.

## Why
Live proof of decision 0029: m365 PR 457 (pin b96045e6) had the label and a review pass, and the bot never objected to the pin. It waited for 45 minutes anyway. A PR that is not record-only needs zero commits on main without a green `ci.yml` run behind them, and the record lanes land a commit every 5 to 15 minutes while main CI takes 10 minutes or more, so main is never fully covered.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Starvation of pin PRs | Batch pins with records | Wait for a quiet gap | Unpredictable, hits every pin PR while lanes run |
| | | Pause record lanes by hand | Does not scale |

## Risks
- A pin PR sits on main without a green main run for up to 10 minutes, up to 5 merges deep. Mitigation: the pin rule is already checked by code (decision 0029), the PR still needs CI at its own head and the independent review, and the red-main freeze stops further merges if main goes red.
- `NOTICE` is attribution text, not code. A PR that changes only `NOTICE` is also batchable now. Mitigation: it still needs review; wrong text is repaired by a normal PR.
- Folders in `batch-paths` must never be guardrail paths. `content/kb/pins/` is guarded by the pin rule instead (`pin-dir`), not by `protected-paths`.

Undo: remove the two lines from `batch-paths` in `.github/workflows/merge-bot.yml`.

Revisit on: 2026-12-15 (with the batch-merge trial verdict).
