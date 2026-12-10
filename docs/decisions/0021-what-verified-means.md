# 0021: What "verified" means and who may grant it

Status: DECIDED on 2026-12-03 (the owner, in his own words in the project chat: "Yes, verified = docs check by independent session") for the core rule. The rows marked Proposed are written for task #601 (epic #119) and the owner can change any of them.
Tier: ask-first

## Decision

A fact or knowledge record is **verified** when it has a pinned official source AND was checked against that source by an independent session that did not write it. In plain words: someone other than the author read the cited official page and agrees it says what the claim says. No tenant test and no human spot check is required for the word "verified".

## What each label means

"Verified" is the plain word for the label `checked-against-docs`. Assumption: no schema change is needed, because `checked-against-docs` already requires `checkedOn`, `checkedBy`, `method` and `nextReview` (`content/schema/knowledge.schema.json`, `docs/design/kb-record-format.md` section 3).

| Label | Means | Who may set it | What it does not mean |
| --- | --- | --- | --- |
| `unverified` | Written, not yet checked by anyone else | The author, at creation | Nothing is claimed about accuracy |
| `checked-against-docs` (shown as "verified") | Every cited source is a pinned official source and a different session read each one and found it supports the claim as worded | A session that is not an author of the record, named in `checkedBy`. Proposed: it sets the label in its own PR that changes only trust fields, and the normal independent PR review applies | It was not run in a tenant. The claim may still fail on a real tenant |
| `tested-in-tenant` | The above, plus the tenant test defined in decision 0020 | Per decision 0020 | Nothing beyond what the test showed |
| `community` | A summary of an outside source, with caveat | The author | Never raised by reading alone |

An author never sets a label above `unverified` on their own record. A script may set `unverified` only. Proposed: an audit under `docs/design/audit-procedure.md` recommends labels and does not change a record.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Who checks | An independent session that did not write the record | The author checks their own work | Authors miss their own errors, and the audit procedure rules this out |
| Extra human check for "verified" | None required | A human spot check on a sample before the word "verified" is used | The owner chose speed and volume. See Disagreement |
| Tenant test for "verified" | Not required, kept as the separate label `tested-in-tenant` | Require a tenant test | A managed Windows device and a demo tenant are not always available, and decision 0020 already covers the stronger label |

## Reason

- The product is called verified, and on 3 Dec 2026 no record was above `unverified` (Verified, whole project review H3 in `docs/reviews/2026-12-03-whole-project-review.md`).
- The one audit so far was a Claude session on text only, 7 records (Verified, same review). That supports "independent session" as the bar, but not an accuracy claim.

## Accuracy is always reported with its sample size

Any statement about how accurate verified records are carries the number audited, for example "0 of 7 audited wrong, count only". A percent is shown only from 10 audited records, as in `docs/design/audit-procedure.md` section 7 and `scripts/kb/accuracy.mjs`. This decision does not set a pass bar. Not yet known: the bar, which the audit procedure sets after the first batch.

## Disagreement

- Objection: the project review (H3) said `checked-against-docs` needs a human spot check on a sample, because two Claude sessions can share the same blind spots (an Assumption stated in the audit procedure).
- The owner decided: verified means a docs check by an independent session. No human spot check is required.
- Revisit on: the first 20 audited records of the autopilot run, or the first record found wrong after it was marked verified, whichever comes first.

## How it is enforced (added 5 Dec 2026, audit finding 6)

`content/validate_kb.py` refuses the labels `checked-against-docs` and `tested-in-tenant` unless the checker is not an author (by name or session id) and an audit ledger entry by that same checker, judged ok, backs the label. Details and limits: `docs/design/audit-procedure.md` section 10. The rule is proved by `content/tests/test_verified_rule.py` and by the `verified-rule` claim of `npm run foundations-check`. Not yet known: whether two sessions that reuse one name can be caught. They cannot today.

## What this does not decide

- Whether the independent session must be a different model or only a different session. Not yet known.
- How the audit procedure and the record format text change to match. Those files are outside this task's paths, so follow-up work links them to this decision.
- The pass bar for accuracy.

## Revisit on:
The first 20 audited records, or the first verified record found wrong, whichever comes first.
