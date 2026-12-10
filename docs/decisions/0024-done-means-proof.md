# 0024: Done means proof

Status: DECIDED on 2026-12-05 (the owner, answer "a" to audit question 6 in the project chat)
Tier: ask-first

## Decision

Nothing foundational is called done, in a pull request, a decision, a summary or a message to the owner, until its line in the foundations check prints PASS. The check is `node scripts/autopilot/foundations-check/run.mjs`. It is read only and prints one PASS or FAIL line per claim. In plain words: "fixed" is something the script says, not something a session says.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| How "done" is shown | A read only script, one PASS or FAIL per claim | Sessions report, and independent reviews check | The owner was told "fixed" several times and it was not (4 rounds on Dec 4). A report is a promise, a script line is a measurement |
| Where the script lives | `scripts/autopilot/foundations-check/`, a guardrail folder | Anywhere in `scripts/` | A session that wants a green line could weaken an unprotected check. In the guardrail folder only the owner's hand merge changes it |
| A claim for a fix not built yet | FAIL | Skip it until the fix lands | A skipped claim reads like a pass. FAIL is what "not done" looks like |
| A claim that cannot read its evidence | FAIL | Warn and pass | Silence must never look like proof |

## Reason

The audit of 4 Dec (`foundations-audit.md`, finding list and fix 10) found that several things called done were promises with no check behind them. The rules the script follows, each with a test in `selftest.mjs` that tries to break it:

1. A claim passes only on evidence it read itself. It looked at nothing, it fails ("checked 0 PRs").
2. A claim that cannot ask GitHub, or cannot read a file, fails.
3. Every claim has a self test with a good case and broken cases (a claim that passes when its thing is broken is the failure we are guarding against).
4. The test file count has a floor in `floor.json` (also guardrail), so deleting a test is visible.
5. The output ends with what the script cannot prove (who pressed merge, whether the daily brief posted, billing, branch protection, whether a reviewer really read the PR).

Facts on 5 Dec 2026 (Verified by running it): of 15 claims, 4 PASS (guardrail PRs never queued for the bot, pins on main, check is protected, test floor) and 11 FAIL. Board lint and stuck tasks move with the live board. Most FAILs are fixes other threads are building (reviewer name rule, protected checks, minutes cap, daily brief, scheduled workflows, verified rule, shared repo secret scan), and two are real findings (a stuck PR, decision 0020 cited while PROPOSED). Assumption: the numbers will move as those fixes land. Not yet known: whether 15 claims are all the claims that matter.

## Go public scan

`run.mjs --go-public --strings-file PATH` is the executable check behind "do not flip a repo public until it passes". It clones a fresh mirror of each repo (all branches, tags and `refs/pull/*`), scans every file version in all of history for the personal strings in the file (plain or `regex:` lines of the scrub list, never committed) and for secret shapes, scans commit messages, author fields, tag messages, issue and PR text, checks the workflow pins, and wants a decision file line `Support confirmed: YYYY-MM-DD`. A hit prints the string's number and where it was found, never the string. Verified on 5 Dec 2026: it finds the scrub strings that still sit in `refs/pull/*` of both repos (main and branches are clean) and in 4 issue or PR texts.

## Known gaps in the check

- Who pressed merge on a guardrail PR cannot be shown (one shared login). The check shows the bot never queued it.
- PRs 80 and 100 were bot merged before preflight and `tick.mjs` became guardrails. They are listed in `floor.json` as exempt. Re-reviewed by hand on 5 Dec 2026: no defect in what they merged. Both files have changed only through hand merged PRs since. In today's `tick.mjs`, `tryApi` still returns a fallback on any error in 4 places (a failed read looks like "no comments" or "no checks"), which fails closed for reviews and open for nothing found; worth a retry fix (audit finding 17).
- Two independent break-it rounds found 19 false PASS paths in total, all fixed and each pinned by a regression test. Known residuals, not fixed: test cases are counted by a text pattern, so a determined author could game the count inside the unprotected `tests/` files (the floor file and the script themselves are guardrails); a wrapper import or preflight line hidden inside a block comment or a shell comment can still satisfy the text match; the issue scan skips PR review comments, review bodies and release notes and stops silently at 100 pages of issues; a pass written by the PR author looks like a reviewer pass because everyone shares one login; the verified rule probe tries one exact author copy only. The real defence against all of these is that this folder needs a hand merge.
- The environment variable `FOUNDATIONS_CHECK_GH` swaps the `gh` program the check calls (`lib.mjs`, made for the self test). Anyone who can set it before the run can make the check read invented GitHub answers and print PASS. So a PASS only counts when the check was run from a clean shell, with that variable unset, and `gh` signed in as the real account. A report of a result should say so. Not yet known: whether to remove the variable and give the self test another way in; that is a guardrail change for a later PR.
- The minutes claim reads the running count in issue 745 (the cache the autopilot tick keeps) plus the runs since it was written, so it finishes in seconds. It ignores `AUTOPILOT_MINUTES_USED` and names its source in the result. The number rests on an issue anyone with access can edit, and can be low by up to 30 minutes of runs (PRs 757 and 756).
- The planner does not run the script yet. That waits until the autopilot is switched on again.

## What this does not decide

- The fixes behind the FAIL lines. Each is its own task.
- When the planner starts running the script every tick.
- A settings key name for the minutes cap: the claim reads `minutes_cap_month` in `docs/autopilot/settings.yml`. The minutes cap fix should use that name or change the claim in the same hand merged PR.

## Revisit on:

After the first week of use, or when a session reports something done while its line is FAIL, whichever is first.
