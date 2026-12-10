# Research: can the weekly Claude usage be read?

Task #329, area #289, epic #279. Tried on 4 December 2026, about 00:22 UTC, from a cloud worker thread on Sonnet 5.5 (Claude Code 2.1.336).

Labels: **Measured** (I ran it and read the result), **Assumption**, **Not yet known**.

## Result

**Measured.** Nothing readable gives a weekly percentage. The only weekly signal is a status word with a reset time. A percentage cannot replace `stop_after` in `docs/autopilot/settings.yml` (the safety lines moved there from issue #99, decision 0019), so the recommendation is to keep it.

## Every readout tried

| # | Readout | Date and outcome |
| --- | --- | --- |
| 1 | `get_session` (claude-code-remote tool), field `external_metadata.rate_limit_info` | 4 Dec 2026, **Measured.** Returned `{"rateLimitType":"seven_day","status":"allowed_warning","isUsingOverage":false,"resetsAt":1796446800}`. `resetsAt` is 2026-12-05T05:00:00Z, which is Saturday 06:00 UTC+1. So the weekly status IS readable now (the earlier note that only the five hour value is readable is out of date). It is a word (`allowed`, `allowed_warning`, `rejected`), never a number. At this reading it was `allowed_warning`, which starts from about 75 percent (**Assumption**, from a 3 Dec run, not from vendor documentation). |
| 2 | `get_session`, field `external_metadata.context_usage` | 4 Dec 2026, **Measured.** `{"max_tokens":500000,"used_tokens":0}`. It describes this session's context window, not account usage, and it read 0 while the session was running, so it is no use. |
| 3 | `claude --help` and `claude doctor` | 4 Dec 2026, **Measured.** The help lists no usage or cost command. `claude doctor` prints install health, update settings and API connectivity only. No usage figure. |
| 4 | Slash command `/usage` or similar inside an interactive session | **Not yet known.** Not tried: it is interactive only, and unattended workers cannot open it. Assumption: such a command exists in the interactive app. |
| 5 | Account usage page on claude.ai | **Not yet known.** Only the owner can open it. No script or worker can read it. |
| 6 | Raw session events | **Not yet known** for a script. An earlier thread (3 Dec) saw a percentage in raw session events. Whether a worker can read those events reliably is not confirmed here. |
| 7 | Anthropic API usage endpoints | Not tried. They need a paid API key, and the owner's rule is to avoid paid Claude API use. |
| 8 | GitHub Actions minutes | Separate quota, covered in `docs/research/actions-minutes.md` (#370). It does not measure Claude usage. |

## What it means

- A worker can read the weekly status word and the reset time. That is enough to stop on `rejected` (already the rule in `docs/autopilot/stop-rules.md`) and to know when the week resets.
- A "stop at 95 percent" rule cannot be enforced, because no readable figure exists (rows 1, 2 and 3).
- `stop_after` in `docs/autopilot/settings.yml` stays as the blunt guard. Its current value, 2026-12-05T06:00:00+01:00, already equals the `resetsAt` time seen in row 1 (2026-12-05T05:00:00Z), so nothing needs changing this week.

## Recommendation

Keep `stop_after`. Re-check `get_session` once a week: a number may appear in `rate_limit_info`. If it does, add a percentage stop rule next to `stop_after` instead of replacing it.

## What this does not decide

- Whether the status word thresholds are fixed. Not yet known.
- Whether row 6 can be read by a script. Not yet known.
