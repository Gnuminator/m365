# Runbook: scrub history and make the repos public

Plan (a), chosen by the owner on 3 Dec 2026: rewrite history in place in Gnuminator/claude-workspace and Gnuminator/m365, ask GitHub Support to purge, then make both public. Scheduled for Saturday 5 Dec 2026, after the weekly reset. Nothing here has been run. Reason for going public: free Actions minutes.

Executable check (decision 0024): `node scripts/autopilot/foundations-check/run.mjs --go-public --strings-file <private list>`. Every line must print PASS before step 8. The strings list stays outside the repo.

Who does what: a fresh thread runs steps 1 to 4 and 6 to 9. Step 5 (force push) needs the owner's own typed go in the thread. Step 8 (changing visibility) is the owner's click or his typed go.

This file will be public and will survive the scrub, so it describes the private things only in general words. Keep the scrub strings in the scratchpad, never in the repo.

## What to remove

Use `git filter-repo` (`pip install git-filter-repo`, **Assumption**: pip works in the cloud container) with `--replace-text` and `--invert-paths`. Replace with neutral words so the docs still read right. Make sure the replace-text rules do not match this runbook itself.

- Private strings from the owner's private list (kept outside the repo): grep both repos for every line of it.
- Account and hosting details. Rewrite any access plan document as a generic least-privilege plan and purge its old versions.
- Any other personal detail that identifies the owner or their setup.
- Any email address that is real. The history scan found email-shaped text in two room JSONs, `docs/design/tenant-evidence.md` and two tests, assumed fictional. **Not yet known**: confirmed by eye. List every match and let the owner look before deciding.

Files where a grep of main hits these words (examples only, the grep over all files and all history is the real check):

- m365: `docs/operating-model.md`, `docs/design/scope.md`, `docs/design/engineering-questions.md`, `docs/design/fundamentals-map.md`, `docs/design/content-model.md`, `docs/design/knowledge-base-and-tools.md`, `docs/research/tenant-options.md`, `docs/research/azureblog-reference.md`, `docs/research/learn-public-coverage.md`, `docs/decisions/0001-site-framework.md`.
- claude-workspace: `docs/access-plan.md`, `docs/operating-model.md`, `docs/unattended-operation.md`.

## Places outside git history

A history rewrite does not touch GitHub's own data. For each of these, check both repos for the same strings:

- Issue and PR bodies, issue and PR titles, issue comments, PR comments, review comments, commit comments.
- Actions run logs and artifacts, releases and release notes, wiki, discussions.
- The repo description and topics.

How to clean each kind:

- **Comments** (issue, PR, review, commit): delete the comment with the API. Deleting removes its edit history. Do not edit in place.
- **Issue and PR bodies and titles**: GitHub keeps every previous version of an edited body, and anyone who can read the repo can open the edited history. So an in place edit is not enough once the repo is public. Either rewrite the text cleanly and then ask Support to purge the old versions (step 7), or recreate the item with clean text and delete the old one (this changes its number, so references break).
- **Actions logs and artifacts**: delete the workflow runs and artifacts that hold the strings.
- **Releases, wiki, discussions, description, topics**: delete or rewrite. Releases and wiki have their own history, so delete rather than edit.

## Order

1. Freeze: stop the hourly autopilot, the merge bot schedule and all working threads. Post one note in the project chat.
2. Merge or close every open PR. A rewrite changes every commit id, so open PR heads break.
3. Clean the places outside git history (section above), in both repos.
4. Fresh mirror clone of each repo (`git clone --mirror`). Run filter-repo on claude-workspace first, then m365. Then rerun the secret scan over all refs, `tests/tenant-evidence.test.mjs`, and `npm run preflight` on a normal clone of the result.
5. Fix the pins locally, with nothing pushed yet. The new claude-workspace commit ids are already known on the local rewritten copy, because filter-repo assigns them. In the rewritten m365 copy, add one commit on top that points the three claude-workspace pins in `ci.yml`, `merge-bot.yml` and `branch-cleanup.yml` at those new ids. Without this, every m365 workflow run fails after the force push, because the old ids no longer exist. These files are guardrail paths, but this commit goes in with the owner's typed go in step 6, not through a PR. Check that the pinned ids exist in the rewritten claude-workspace copy.
6. The owner's typed go. Every force push happens after it, none before. Filter-repo removes the `origin` remote, so first run `git remote add origin <url>` in each rewritten copy. Then force push claude-workspace first and m365 second, branches and tags explicitly (`git push --force origin 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'`). Do not use `git push --mirror`: GitHub rejects updates to `refs/pull/*`, so a mirror push errors on them. Delete the merged `claude/*` branches (about 40 in m365, 38 of 41 branches at the last count) instead of pushing them.
7. Open a GitHub Support ticket for each repo: remove cached views and `refs/pull/*` for the old commits, purge old versions of edited issue and PR text, and run garbage collection. Say plainly that the repos are private now and will go public once the purge is confirmed.
8. After Support confirms in writing, make claude-workspace public first, then m365. Before flipping, set Actions to require approval for all outside contributors and keep fork PR workflows without secrets.
9. Restart the autopilot, the bot and the threads. Record the whole thing as a decision file in `docs/decisions/`.

## The risk that must be named

A force push does not remove `refs/pull/*` (m365 has 88 pull requests) or cached commit ids. While the repos are private this is harmless. It matters only at step 8, so step 8 waits for Support. If Support refuses or is slow, do not flip. Fallback is plan (b): publish the rewritten code in a new repo and keep the private repo as the board. Costs: issues move one at a time with new numbers, pull requests cannot move, so references like #593 and #99 break. Not recommended unless (a) fails.

## Merge bot in a public repo

The bot uses `issue_comment`, `workflow_run` and `schedule`, not `pull_request_target`, which GitHub restricts on public repos (claude-workspace decision 0008; the first public run failed to start for that reason). Label first, then post the pass comment. It trusts only OWNER, MEMBER and COLLABORATOR for the review pass comment, so a stranger cannot fake a pass (checked in `merge-bot.yml`, one read, not tested with a real outsider). A public repo cannot call reusable workflows in a private repo, which is why claude-workspace goes public first.

## Done when

Both repos are public (flipped 10 Dec 2026, on fresh repos), CI and the bot run green on a trivial PR, a full-history secret scan and the tenant test pass on the public copies, and the decision file is merged.
