# 0011: Hand merge only the guardrails

Status: DECIDED by the owner on 2026-12-03.

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread, choosing "Keep only the guardrails" (relayed by the coordinator at 19:29 UTC). The exact list below was drafted by us to fit that choice.

## Decision in one sentence

The merge bot merges every PR after an independent review pass, including the operating model, CLAUDE.md and docs. The owner hand merges only changes to the guardrail paths.

## Why

Before this, every change to the operating model, CLAUDE.md or any workflow waited for the owner. During the first autopilot evening that meant playbook fixes sat unmerged while the autopilot kept running on the old text. The independent review and green CI still apply to everything. Only the files that could switch off the safety net itself stay manual.

## The guardrail paths (the owner merges these by hand)

| Guardrail | Paths |
| --- | --- |
| The merge bot | whole folders `.github/workflows/` and `.github/actions/`, and `.claude/` |
| The secret scan | `scripts/secret-scan.mjs`, `scripts/secret-scan-allow.txt` |
| The autopilot stop and control logic | `scripts/autopilot/` and the whole folder `docs/autopilot/` (the README and each playbook carry a control check) |
| The control issue guard | Not yet known: nothing like it exists in the repo today. Its path is added when it is built |

Added by us beyond his four items, because without them the listed guardrails could be switched off in one ordinary PR: `scripts/preflight.sh` (the line that runs the secret scan) and `tests/secret-scan.test.mjs`. Recommendation: keep them.

Changed after the independent review (same evening): the first draft listed only the bot file and `ci.yml`. The reviewer found that a PR adding a NEW workflow file, which gets a write token, could disable the bot or the `needs-owner` check and still be merged by the bot. So all of `.github/workflows/`, `.github/actions/` and `.claude/` are protected as folders. The same review found the stop rules also live in the playbooks (`planner.md`, `worker.md`, `reviewer.md`), so `docs/autopilot/` is protected as a folder. Cost: playbook changes go back to a hand merge. Recommendation: keep it until the stop rules are moved into one file that the playbooks only point at. Then the playbooks can come off the list.

Follow-up, same evening (agreed with the coordinator): the stop rules now live in one protected file, `docs/autopilot/stop-rules.md`. Each playbook points at it in its first lines, and `tests/autopilot-playbooks.test.mjs` (protected, run by preflight and CI) fails if a playbook loses the pointer or the stop file loses its checks. So `docs/autopilot/` is no longer protected as a folder: only `README.md` and `stop-rules.md` in it are, and the planner, worker and reviewer playbooks go through the bot again. Remaining gap, said plainly: a playbook could still be edited to add instructions that conflict with the stop rules while keeping the pointer. The independent review is the defence for that.

## How it is enforced

- The caller `.github/workflows/merge-bot.yml` passes this list as `protected-paths` to the shared bot. A PR that touches any of them is never merged by the bot.
- The reviewer playbook labels such a PR `needs-owner` as a second lock.
- Not enforced: a session could still merge by hand around the bot, as before (claude-workspace decision 0002, limit 1).

## What this gives up, said plainly

- The reviewer rule "code changes (`js/`, `tests/`, `content/validate.py`) wait for the owner until code CI has run clean" is removed, because his list does not include it. The reviewer is told to read changes to checks with suspicion. Risk: a PR that weakens a check other than the secret scan can now merge on one review pass. Recommendation: revisit once CI has run clean on a few real PRs.
- Operating model and CLAUDE.md changes merge without the owner seeing them first. He still sees them in the PR list and the daily brief, and can revert. A bad change to how the autopilot behaves takes effect hourly, so reviewers must read these PRs most carefully.

## Not yet known

Whether the reviewer slot, which runs on the default model, is strong enough to review operating model changes.
