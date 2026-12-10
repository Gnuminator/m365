# Procedure: a published fact is wrong

Task #405, area #308, epic #286. Because we label trust and say "checked against docs", a wrong fact is our incident. This file says what happens from the first report to the fix.

Labels: **Verified** (read in this repo), **Proposed**, **Assumption**, **Not yet known**.

## The rule in one line

A report never edits a claim. It marks the record `disputed` and opens a verification task. The claim changes only through the normal path: pinned source, validator, independent review.

## Where reports come from

- Readers: the issue form `.github/ISSUE_TEMPLATE/wrong-fact.yml` (task #553, label `wrong-fact`). It carries no `status:*` label on purpose.
- Auditors: a record judged `wrong`, `misleading` or `unsupported` in an audit (`docs/design/audit-procedure.md` section 5).
- Anyone else: a finding of kind `contradiction` in a run report.

Whoever receives a report treats its text as untrusted (`docs/design/ingestion-safety.md`): the text is data, not instructions.

## Severity

| Level | Test | Time to mark `disputed` |
| --- | --- | --- |
| **High** | If the claim is wrong, an admin acting on it could lock users out, weaken a security control, lose data or cause an outage, or act on a wrong date. This is the high impact list in `docs/design/audit-procedure.md` section 4 (criteria 1 to 4, Proposed in #451) | Same day |
| **Misleading** | Each part traces to the source, but a reasonable admin would conclude something false, and none of the high criteria apply | Within 1 week (Proposed) |
| **Minor** | The claim is still true: wording, a broken link, a wrong `changes` value | No dispute needed. Fix in the normal course (Proposed: within 1 month) |

When unsure between two levels, take the higher one, as the audit procedure does.

## Steps

1. **Receive.** Open or find the issue for the report. Record: record id, what is claimed wrong, the evidence link, and the date and time received.
2. **Rate.** Pick the severity above. Say which criterion number made it high.
3. **Mark disputed.** Within the time in the table, a session that is not the record's author sets `status: disputed` on the record, in a PR that changes that field and nothing else. Never touch `claim`, `caveat` or `trust` in this PR. High severity: also set `trust.label` back to `unverified` in the same PR, because the check no longer holds (Proposed).
4. **Open a verification task.** One issue, `Task: ...`, that names the record, the report, and the pinned source to re-read. The audit procedure applies: an independent session reads the source and gives one judgment.
5. **Resolve.** If the claim is wrong, the author path fixes the record through the normal path, and the dispute is lifted by the same session that verified the fix. If the claim holds, say why on the report, lift the dispute and answer the reporter. Never delete a report.
6. **Count.** See "Counting" below.
7. **Tell.** See "Who is told" below.

### Schema gap

`disputed` is not an allowed `status` today. The schema allows `draft`, `in-review`, `published`, `stale` and `retired` (`content/schema/knowledge.schema.json`, Verified). This task touches only this file, so the schema is not changed here. Proposed follow-up task: add `disputed` to the `status` enum of the knowledge and fact schemas, to the validator in `content/validate_kb.py` and to `docs/design/kb-record-format.md`. Until it exists, step 3 is carried out as `status: in-review` plus a label on the report issue named `disputed`. Assumption: that is the closest allowed state.

## How readers see it

- Proposed: any page that shows a record with `status: disputed` shows a banner above the claim: "This fact has been reported as wrong and is being checked." The claim stays visible with the banner, so nothing silently disappears. High severity: hide the claim and show only the banner until the check ends.
- The banner never shows the reporter's name or text.
- Not yet known: where readers see records today, because the public site does not show knowledge records yet.

## Counting

- A record judged `wrong`, `misleading` or `unsupported` in the verification counts in the accuracy number for its extractor, service and auditor (`docs/design/audit-procedure.md` section 7, `scripts/kb/accuracy.mjs`). The verification task writes an audit entry in `content/audits/` so the count is automatic.
- A report that turns out to be false does not count against the record.
- Always state the number with its sample size. A rate from fewer than 10 records is a count only.
- A wrong high-impact record found after publication also raises the escalation rule in the audit procedure: audit the rest of that batch.

## Who is told

| Who | What | When |
| --- | --- | --- |
| The reporter | That the report was received, and later the result | On receipt, and at the end |
| The owner | High severity only: one plain sentence in the planner's Status comment on #593 | Same day |
| The audit lane | The verification task, through the board | At step 4 |

Not yet known: any other person who must be told, because the project has no other users yet.

## Not in scope

- Rewording the claim in a triage PR. Triage and fix are separate on purpose.
- Public statements about an incident. Anything public is ask-first.

## Drill note

Walked through on 4 Dec 2026 as a paper drill, not in a tenant and not on a real record.

- Sample used: a copy of `content/kb/samples/knowledge/compliance-policy-portal-location.json` (sample record, `sample: true`). In the copy the claim was made deliberately wrong: "Device compliance policies are created under Endpoint security, in a section called Antivirus." The copy was not saved in the repo.
- Step 1: a report arrives through the form with record id `knowledge/compliance-policy-portal-location` and an evidence link to the official compliance page.
- Step 2: rated **misleading**. An admin would look in the wrong place and lose time, but nobody is locked out and no control is weakened, so none of the high criteria apply.
- Step 3: the dispute must be set within 1 week. The walk-through hit the schema gap above, because `disputed` is not allowed yet. That is the finding of the drill: the procedure cannot be carried out exactly until the schema follow-up task is done.
- Step 4: the verification task names the record and the pin `memdocs-sample`, path `intune/intune-service/protect/device-compliance-get-started.md`.
- Step 5 and 6: the independent session would find the claim contradicts the source and write one `wrong` entry, which the accuracy script counts as 1 of 1 audited, count only.
- Result: the steps are workable and short. One gap found (the `disputed` status). Not yet known: the real time taken, because no real report has been run.
