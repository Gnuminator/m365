# 0026: Protect the checking code and the number of tests

Status: DECIDED on 2026-12-05 (the owner, typed "a" to audit question 2, option A)
Tier: ask-first

## Decision
Changes to the validators, the test count floor, `package.json` and the reviewer playbook, and any deletion of a test file, are hand merged by the owner. New tests stay free: the bot merges them after review.

Plain words: an agent can no longer loosen the code that checks its own work, or delete a test, and have the bot merge it. It can still add tests whenever it likes.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| How much to protect | A: validators, `reviewer.md`, test deletions, a test count floor | B: keep 0011 and build a daily merged-PR check; C: protect all of `tests/` | A is the smallest change that stops an agent weakening its own checks. B depends on a daily check that was never built. C sends almost every PR to the owner. |
| How deletions are caught | New bot input `protected-delete-paths` for `tests/` and `content/tests/`, plus the floor in preflight and CI | Protect the whole folders | Editing or adding tests stays on the bot. Deletion needs a rule that looks at the file status, so the bot got a small new input (claude-workspace PR 21). |
| Where the floor lives | `scripts/test-floor.json`, checked by `scripts/check-test-floor.mjs` in preflight step 7b | A number inside a test file | The floor and its checker are guardrail paths, so the bar cannot be lowered in a normal PR. |

## What is now a guardrail path
- `content/validate.py`, `content/validate_kb.py`, `scripts/check-decisions.mjs`
- `scripts/check-test-floor.mjs`, `scripts/test-floor.json`, `tests/test-floor.test.mjs`
- `package.json` (its `test` script decides what `npm test` runs; Assumption: nothing else in it matters to the checks today)
- `docs/autopilot/reviewer.md` (removed from the "not guardrails" sentence in README rule 3)
- Delete protected, not edit protected: everything under `tests/` and `content/tests/`

Enforced in two places that must agree: the `protected-paths` and `protected-delete-paths` inputs in `.github/workflows/merge-bot.yml`, and README rule 3 in `docs/autopilot/README.md`. `tests/guardrail-list.test.mjs` fails if they differ. The reviewer also labels such a PR `needs-owner`.

## Reason
Facts (audit finding 9, Verified): deleting a test file passed preflight (34 test files to 33, exit 0) and the bot would have merged it. Git history shows no deleted test file, so this was a hole, not something that happened. On 3 Dec the owner chose honour-system merges plus a daily merged-PR check (decision 0011). That check was never built (audit finding 3), so the compensating control did not exist.

## Disagreement
- Objection: decision 0011 said guardrails should be only what could switch the safety net off, and warned that protecting more brings back the waiting that 0011 removed.
- The owner decided: option A on 2026-12-05, which reverses 0011 for these files only. Expect a few more hand merges per week, only when a validator or a deletion is involved.
- Revisit on: 2026-12-19, or after 10 hand merges caused by this rule, whichever is first. Look at how many were real changes to checks and how many were noise.

## What this does not decide, and known gaps
- The floor counts passing tests, it does not read them. A test can be weakened (an assertion loosened) or swapped for a trivial one without the count dropping. Independent review is the defence.
- Found by the independent review and closed: a stray `unittest.py` in the repo root could replace the python test runner, and a test could print a fake "Ran 9999 tests" line. Preflight now runs python with `-I`, and the python count comes from a small driver writing to a private temp file. Remaining: padding the count with trivial tests, and a test that deliberately writes to that temp file, are only caught by review. The floor is a tripwire for deletion, not proof of quality.
- Second review, closed: a test could rewrite the floor checker or a validator while preflight ran. Preflight step 8 now fails when any tracked file differs at the end from the start. Second review, NOT closed: a malicious python test shares a process with the counter, so it can report a fake count or turn skips into passes; a node test that exits early is only caught by the count. These need a deliberately hostile new test file, so the defence is the reviewer reading every new test file, not the floor. Said plainly: the floor stops accidents and lazy deletions, not a determined agent.
- Existing tests are edit-open on purpose (option A). An agent can still edit a test file so that it asserts less. The reviewer is told to read such edits with suspicion.
- Not protected, on purpose: `planner.md` and `worker.md` (0011 keeps them on the bot), `content/schema/` and `content/vocab/` (a loosened schema weakens validation; open question for the owner), `CLAUDE.md`.
- A rename of a test file within `tests/` counts as a deletion and goes to the owner. That is rare and accepted.
- Raising the floor after tests were added is a guardrail PR. Until then new tests are simply counted above the floor, so the floor is a minimum, not a target.
- Who merged by hand still cannot be proven (audit finding 2, Q5).

## Revisit on:
2026-12-19, or after 10 hand merges caused by this rule.
