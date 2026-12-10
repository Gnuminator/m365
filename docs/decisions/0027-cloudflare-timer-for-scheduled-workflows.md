# 0027: A Cloudflare timer starts the scheduled workflows

Status: DECIDED on 2026-12-05 (the owner, tapped option A on the decision card "How should we make the 3-hourly merge bot backstop reliable?")
Tier: ask-first

## Decision

A free Cloudflare Worker starts the merge bot every third hour and branch cleanup once a day, using `workflow_dispatch`. In plain words: GitHub's own timer is unreliable, so a different timer pokes the same workflows.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| What starts the scheduled runs | A Cloudflare Worker cron trigger calling `workflow_dispatch` | GitHub `schedule` only, or the cron every 90 minutes | GitHub dropped about half the runs in the first 18 hours. A faster GitHub cron only improves the odds and costs about 240 minutes a month |
| Token for the Worker | Fine-grained GitHub token, m365 only, Actions read and write, 1 year | Classic token | Smallest reach. It can start workflows and nothing else |
| Accept best effort and relax the check | No | Yes | A silent gap of 9 hours or more stays possible and the check would hide it |

## Reason

Facts (Verified 5 Dec 2026 from the Actions API): the `schedule` event does fire. m365 has 4 scheduled runs ever (merge bot 4 Dec 13:27Z, 22:32Z, 5 Dec 07:52Z; branch cleanup 4 Dec 13:54Z), each about 10 seconds. The cron is every 3 hours, so the gaps of 9 hours mean about half the runs never started, and the 5 Dec 04:17Z cleanup did not run. The audit line "never fired" was wrong. Workflows are active, on the default branch, with valid syntax. Cause: Assumption that GitHub's scheduler is best effort and drops or delays runs. Not yet known: whether public repos behave better. claude-workspace has no `schedule` trigger at all, so it has no backstop.

What changes in the checks: dispatched runs count when they start at minute 7 of every third UTC hour (merge bot) or at 04:37Z (cleanup), within 10 minutes. Every dispatch uses the owner's login, so the clock is the only way to tell the Worker from a person. A manual run at exactly that minute would be counted, which is accepted. The Worker's token expires: `schedule_token_expires` in `docs/autopilot/settings.yml` is a date the owner writes, and the check fails 14 days before it.

Dispatched runs cost the same Actions minutes as scheduled ones (about 1 minute each, 8 a day). The Worker itself is free.

## What this does not decide
- A backstop for claude-workspace's merge bot.
- Worker monitoring beyond the foundations check.

## Revisit on:
The token expiry date, or if the Worker misses runs in the check.
