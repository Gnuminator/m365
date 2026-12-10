# Quality: provenance and independent review

How we say where a piece of work came from and how far to trust it. The detailed rules live in two places, and this page only names them and ties them to the pull request:

- Trust labels shown to visitors and how they are earned: `docs/design/content-model.md` section 5.
- What an independent auditor reads, judges and must not do: `docs/design/audit-procedure.md`.

If this page and those two differ, they win.

## Provenance states of a change

Every pull request is in one of these states. **Assumption:** these three names are from task #7 and are for pull requests and drafts only. They are not the visitor trust labels, which stay `unverified`, `checked-against-docs`, `tested-in-tenant` and `community`.

| State | Meaning | What it needs |
| --- | --- | --- |
| `ai-drafted` | An agent wrote it and nobody else has read it | Preflight passed. Anything not checked is listed as "Not yet known" in the PR |
| `ai-drafted-reviewed` | A different session read it at the current head commit and found nothing open | A comment `Review by <reviewer>: pass at <full sha>. Findings: none open.` from a session that did not write the change |
| `human-reviewed` | The owner read it | His own words in the thread, or his merge of a guardrail change |

A push after a review makes the review stale, so the reviewer reads again. Only `ai-drafted-reviewed` or `human-reviewed` changes are merged.

## What an independent review checks

The reviewer is not the author and does not share the author's session id. The reviewer:

1. Reads the diff at the head sha and records the full sha.
2. Checks the change touches only the paths its task lists, and nothing on the guardrail list (`docs/autopilot/README.md` rule 3).
3. For content, reads each cited source before the claim and checks the claim says no more than the source (`docs/review-checklist.md`).
4. Reads any change to a check with suspicion for a weakened check.
5. Posts the one-line verdict in the shape the PR template shows.

A review does not change a trust label in a record and does not replace the audit of knowledge records. Fixes go back to the author.
