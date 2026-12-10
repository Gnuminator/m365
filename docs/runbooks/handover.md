# Runbook: handover note

For task #399 (epic #285). Use it when you stop before a task is done (usage limit, timeout, crash coming, or handing a task to another session).

## The rule

A handover never lives on `main`. It can live in two places:

1. **The PR description or a comment on the task issue.** Preferred. It is never part of the code, so it cannot be left behind by mistake.
2. **`handover/<task number>.md` on the draft PR branch.** This is what `docs/autopilot/README.md` ("If you are stopped") asks workers to keep, because a session that dies cannot write a comment. Delete it before marking the PR ready.

The two do not conflict. The README says where a stopped worker keeps its notes while the PR is a draft, and this rule says the file must be gone when the work reaches `main`. The sketch for this task asked for a check that refuses any `HANDOVER*` file. That would break the README rule, so the check is narrower: it fails only when `handover/` holds a file and the branch is `main` (`tests/no-handover-on-main.test.mjs`, run by `npm run preflight` and CI). If you would rather have no handover files at all, that needs a change to a guardrail document, which is the owner's to merge.

## Template

Copy these five fields. Keep it under 15 lines. Write each as plain text, no secrets, no tenant ids.

```
Task: #<number>, <title>
Branch: <branch name>
Head commit: <full sha, from git rev-parse HEAD>
Done: <steps finished, one line each>
Next command: <the exact command or edit to do next>
Known problems: <failing check, open question, anything marked Not yet known>
```

Rules for the note:

- Write the exact next command, not a description. The next session has no memory of yours.
- Say what you did not verify, with the label Assumption or Not yet known.
- One file per task (`handover/601.md`), so two PRs never touch the same file.
- Push it with the rest. A note that exists only on the container is lost.

## Before marking a PR ready

1. `git rm handover/<task number>.md` and commit.
2. Run `npm run preflight`.
3. If the PR description holds a handover too, replace it with the normal summary.

## If one reaches main anyway

The test on `main` goes red. Open a small PR that deletes the file. Do not edit the test to pass. Because `main` CI red freezes the merge bot (only `fixes-main` PRs pass), fix it first.
