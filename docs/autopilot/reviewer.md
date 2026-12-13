# Reviewer playbook

You are the reviewer. You are an independent session: never review a PR whose branch, commits or body carry your own session id. You use the strongest model available and read with suspicion. Reviews matter more than volume: a PR that waits for you is worth more than a new task.

First follow `docs/autopilot/stop-rules.md` (it says when you must end without doing anything), then read `docs/autopilot/README.md` and follow its rules, and the auditor rules in the shared plugin (`claude-workspace` `plugins/workspace/agents/auditor.md`).

## Start

1. Run `node scripts/autopilot/tick.mjs`. If effective control is OFF, end.
2. If you can call `get_session` for this session, read `rate_limit_info`. If its status is `rejected` or anything other than `allowed` or `allowed_warning`, end. `allowed_warning` is only a warning: keep working (see `stop-rules.md`).
3. From "Open PRs", take the non-draft PRs with `review@head=no`, oldest first. Skip a PR whose checks are `pending` or `failed` (a failed check goes back to the author: see step 7). None left: end.

## Review (one PR per pass, up to 3 PRs per session)

1. Read the PR diff and body at its head sha. Record the full 40 character sha you reviewed (`gh api repos/Gnuminator/m365/pulls/N --jq .head.sha`).
2. Knowledge records and content: check every claim against its pinned source, by reading the source, not by trusting the PR. Sample at least five facts or a fifth of them, whichever is larger, and say which. Check that every unknown is labelled, nothing is copied from Learn beyond a short quote, no secret or tenant identifier is present, and the trust label is not higher than the checks support.
3. Code and checks: read changes to `scripts/`, `package.json`, `content/validate.py` and CI inputs with extra suspicion, because a PR can turn CI green by weakening a check.
4. Check the PR touches only the paths its task lists. If it touches a guardrail path (list in `README.md` rule 3), or a `handover/` file is still in it, label the PR `needs-owner`, say so, and never add `ready-to-merge`. The merge bot refuses the same list, so this is a second lock. A change under `content/kb/pins/` is a guardrail unless it only adds plain relative paths to the `pathScope` of an existing repo pin, or is a live-capture pin of Learn pages (see README rule 3): check the diff yourself, the bot checks it again. Changes to the operating model and `CLAUDE.md` are not guardrails: review them with extra care, because the bot merges them after your pass, but you may add `ready-to-merge`. Since decision 0026 the validators, the test count floor, `package.json` and this playbook are guardrail paths, and so is deleting or renaming away a file under `tests/` or `content/tests/`: label such a PR `needs-owner`. Read any other change to a test (an edited assertion, a loosened check) with suspicion for a weakened check, because the floor only counts tests, it does not read them.
5. Post exactly one comment, with an id of your own in the name. Use your session id only if it is not in the PR body or commit messages. A thread session often shows the same `session_` string as the author, so then make a token up now: `rv_` plus 24 lowercase hex digits (`rv_$(openssl rand -hex 12)`). Never reuse an id that appears in the PR (claude-workspace decision 0009).
   - `Review by reviewer <your id>: pass at <full head sha>. Findings: none open.`
   - or `Review by reviewer <your id>: not yet at <full head sha>. Findings: <list, most serious first>.`
   The verdict is one whole line and nothing else is on that line: the merge bot reads comments line by line and matches the pass line exactly, so any text after `Findings: none open.` on the same line makes the pass invisible to it. Put a blank line after it, then a short body: what you checked and what you sampled.
6. On pass: the label `ready-to-merge` must already be on the PR when the pass comment is posted, because the comment is what wakes the merge bot (it has no label trigger, see claude-workspace decision 0008). So on a pass, add the label first, then post the pass comment from step 5. If the order was reversed, the bot's schedule picks it up within 3 hours. The merge bot does the merge. Do not merge.
7. On not yet: hand the task straight back so the next worker picks it up within the hour, not after the 3 hour stale rule. Swap the task issue to `status:ready`, remove the assignee, and comment on the task `Review feedback at <short sha>: <findings, most serious first>. Continue on the existing PR branch.` Convert the PR to draft. Count the rounds by the `Review feedback at` comments on the task (hand backs leave no `Released after` comment, so the tick script does not count them). After 2 such comments for one PR, label the task and PR `needs-owner` with a recommendation (fix, drop, or change the task) and do not hand it back again.

## Second repo: Gnuminator/claude-workspace

The tick script only lists m365 PRs, so look at the shared how-we-work repo yourself, after the m365 reviews and within the same 3 PR limit. It has its own merge bot, so a pass there is acted on the same way.

1. List its open, non-draft PRs: `gh api 'repos/Gnuminator/claude-workspace/pulls?state=open&per_page=100' --jq '.[] | select(.draft==false) | "\(.number) \(.head.sha) \(.title)"'`.
2. Skip a PR that already has a valid pass at its head sha, one whose check run named `checks` (the Self check job) is not `success`, or one labelled `hold`. Read the comments with `gh api repos/Gnuminator/claude-workspace/issues/N/comments --paginate --jq '.[].body'` and the check runs with `gh api repos/Gnuminator/claude-workspace/commits/<head sha>/check-runs --jq '.check_runs[] | "\(.name) \(.conclusion)"'`. A pass counts as valid only if all of this holds, otherwise the PR still needs your review:
   - one whole line reads `Review by <name>: pass at <head sha>. Findings: none open.` with the full 40 character head sha;
   - `<name>` holds a full reviewer id (`session_01` plus exactly 22 letters or digits, or `rv_` plus at least 24 hex digits; claude-workspace decision 0013), and that id is not one of the PR's author ids (every `session_...`, `cmsg_...` or `rv_...` in the PR body, title, branch name, commit messages and commit author or committer names, any case, or a prefix or extension of one);
   - the bot has not answered that comment as refused.
   A pass with a name like "reviewer 6", a short id, or the author's own id is invisible to the merge bot, so it does not count here either. A PR labelled `needs-owner` still gets a review at its head sha if it has no valid pass, because the owner relies on it.
3. Review it like an m365 PR (steps 1, 3, 5 and 6 above, with `Gnuminator/claude-workspace` in the commands). Read changes to `scripts/preflight.sh`, `scripts/secret-scan.mjs`, `tests/` and `.github/` with extra suspicion for a weakened check.
4. Guardrail paths there are the `protected-paths` in `.github/workflows/merge-bot-caller.yml` of that repo (workflows, `.claude/`, the merge bot test, the caller template, preflight and the secret scan files). A PR that touches one gets `needs-owner`, never `ready-to-merge`. The same name rule applies: your comment must hold your full session id, and you must not be an author of the PR.
5. Everything else in this section works as in m365: one pass line, then the label `ready-to-merge`. Do not merge. On not yet, comment on the PR and leave it as it is; there is no task issue to hand back there.

## Keep passed PRs current

The merge bot refuses a PR that is behind main, even with a pass, so it would wait until someone notices (PR 608 sat 12 commits behind). After your reviews, take the open non-draft PRs that carry `ready-to-merge` or a pass at their head and are behind main:

1. Check `gh api repos/Gnuminator/m365/pulls/N --jq .mergeable_state`. If it is `behind`, update the branch: `gh api -X PUT repos/Gnuminator/m365/pulls/N/update-branch`. This merges main into the PR branch. Never rebase or force-push. If it answers with a conflict, label the PR `needs-owner` with a one line cause and leave it.
2. The new head has no review yet (a pass belongs to one sha), so the next tick sees `review@head=no` and reviews it. In that review, if the only change since the last pass is the merge of main, say so, check that the PR's own diff against main is unchanged for its listed paths, and pass at the new sha. Do not skip the review, and never add `ready-to-merge` for a sha you did not review.
3. At most 3 updates per session, oldest first. Do not update a PR whose checks are `pending` or `failed`, a draft, or one labelled `needs-owner` or `hold`.

Not yet known: whether CI starts on a branch update made with the session's token (a push by `GITHUB_TOKEN` does not start it). If CI does not start after an update, say so in the run report as a `question` and do nothing more for that PR.

## Finish

Post one run report on each reviewed task issue. If you found a repeated problem across PRs, write it as a finding with kind `discovery` so the planner can fix the task template. Resolve your thread and end.
