# Runbook: main is red

Issue #396, area #305, epic #285. Read this when the planner snapshot says `Main CI: red`, or the merge bot says merges are paused because main CI failed.

## What "red" does

- The merge bot pauses all merges while the latest finished run of the post-merge CI on main failed or timed out (decision 0017). Only a PR labelled `fixes-main` can still be merged.
- The planner creates one task "Fix red main" (`status:ready`, `priority:0`, `size:S`) and promotes nothing else that tick (`docs/autopilot/planner.md` step 3).
- The pause lifts by itself when a green run finishes on main.

## Where to look, in order

1. **Find the failed run.** CI is `.github/workflows/ci.yml`, which runs `sh scripts/preflight.sh` through the shared workflow. In a cloud session `gh run list` is not available, so use the API:

   ```
   gh api -X GET "repos/Gnuminator/m365/actions/workflows/ci.yml/runs?branch=main&per_page=10" \
     --jq '.workflow_runs[] | "\(.id) \(.event) \(.conclusion) \(.head_sha[:8]) \(.created_at)"'
   ```

   Note the first `failure` and its `head_sha`. After a merge the bot starts CI with `workflow_dispatch`, so the event may not be `push`.
2. **Read the failing step.** Jobs, then the log:

   ```
   gh api repos/Gnuminator/m365/actions/runs/<run id>/jobs --jq '.jobs[] | "\(.id) \(.name) \(.conclusion)"'
   gh api repos/Gnuminator/m365/actions/jobs/<job id>/logs | grep -n -E "not ok|error|Error|Found" | head
   ```

   Preflight prints a step number (`1/6` to `6/6`), see `scripts/preflight.sh`. The first line that says `not ok` or `error` is usually the cause. Steps: room content, knowledge base records, secrets, em and en dashes, JavaScript syntax, tests.
3. **Find the merge that caused it.** The failing `head_sha` is a merge commit. `git log --first-parent -5 <sha>` lists the last merges; the one at `<sha>` is the first red one. If two PRs each passed alone and clash together (decision 0017 names this risk), the cause is in files of both, and the newest merge is the one to fix or revert.
4. **Check whether it is a one liner.** If the fix is small and clear (a test expectation, a missing vocabulary entry), fix forward. If not clear within one attempt, revert.

## How to revert a merge

On a branch from fresh main, not on main itself:

```
git fetch origin main
git checkout -b claude/revert-<pr number> origin/main
git revert -m 1 <merge commit sha>
npm run preflight
git push -u origin claude/revert-<pr number>
```

`-m 1` keeps the main line and undoes the PR's side. Then open a PR whose title starts with `Fix main:`, whose body names the red run and the reverted PR, and add the label `fixes-main`. Never rewrite history and never push to main.

If the reverted PR's task is `status:in-review` or `status:done`, set it back to `status:ready` with a comment, so the work is picked up again.

## Who may do what

| Step | Who |
| --- | --- |
| Open a revert or fix PR | Any worker or interactive thread. It is a normal task, so the claim rule applies (one claim per task) |
| Review it | The independent reviewer, at the current head sha, like any PR |
| Merge it | The merge bot, because the PR has `fixes-main` |
| Merge by hand | The owner, only when the revert or fix touches a guardrail path (workflows, `.github/actions`, `.claude/`, preflight, the secret scan, `scripts/autopilot/`, `docs/autopilot/README.md`, `docs/autopilot/stop-rules.md`) |

Do not label an ordinary PR `fixes-main` to get past the pause. The label is for the fix of the red run only.

## Past red run (checked against this runbook)

One existed. CI run 47211867830 on main failed on 3 December 2026 at 21:55 UTC, at the merge of PR 633 (`claude/groundwork-513-tenant-evidence`). Step 6 (tests) reported `not ok 81 - the repo has no tenant evidence`: the test is the one from PR 633. Assumption, from project notes and not re-checked here: PR 627 added text that this test rejected, in a different file, so each PR was green alone. Steps 1 to 3 above find this in a few minutes. The fix was PR 646, "Fix main: allow reserved test domains in tenant evidence test", a fix forward with the `fixes-main` label, merged at 21:58 UTC. No revert was needed.

Not yet known: how a red run caused by a timeout or an Actions outage looks in the logs. If the log shows no `not ok` or `error` line and the job was cancelled or timed out, run CI again through the merge bot or ask the owner, and do not revert on a guess.
