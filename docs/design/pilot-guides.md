# Pilot guides: the first three

Task #508, area #147, epic #145. Picks three topics for the pilot Guides (old issues #34 and #37, trust level 1: checked against docs, no screenshots, `docs/design/content-model.md` section 5). Nothing is written here beyond the choice and the reasons.

## The rule used

A pilot topic must stand on audited records. "Audited" means the record is listed with judgment `ok` in a ledger in `content/audits/` (task #269). The audit that exists is `slice1-knowledge-2026-12-03`, which covers all 7 records of the first slice. All 7 are judged `ok`. Their trust label is still `unverified`, because an audit recommends a label and a later change sets it.

## The three picks

| # | Guide | Audited records behind it | Why |
| --- | --- | --- | --- |
| 1 | Create the Intune compliance policy before you require a compliant device | `knowledge/ca-compliant-device-needs-compliance-policy-first` | The ordering mistake is the most likely way to lock users out, and the record says it plainly. Small, with a clear verify step |
| 2 | Require a compliant device with a Conditional Access policy | `knowledge/ca-compliant-device-supported-platforms`, `knowledge/ca-grant-controls-all-or-one`, `knowledge/ca-compliant-device-needs-compliance-policy-first` | The core slice 1 task, a real admin job, and three records cover its platforms, combining controls and prerequisite |
| 3 | What a compliant device requirement does not cover | `knowledge/ca-compliant-device-does-not-block-enrollment`, `knowledge/ca-device-code-flow-no-device-controls`, `knowledge/ca-compliant-device-supported-platforms` (the InPrivate rule) | Three audited gotchas make one useful guide, and it is the part admins most often get wrong. Written as a short guide with a verify step, not as an essay |

## Where this differs from the recommendation on the issue

The issue's default third pick was **report-only mode**. I did not take it, and I suggest the owner keeps it that way:

- No audited record has report-only mode as its subject. It appears once, inside the claim of `ca-compliant-device-needs-compliance-policy-first` ("start the new policy in report-only mode"). A guide on it would be written mostly from memory, which breaks the rule "each pilot topic has audited records".
- The ordering advice (use report-only first) is still in pick 1 and pick 2, so the reader gets it.
- If report-only should be a pilot, the way is: write and audit one knowledge record for it first, then swap it in as a fourth topic. Not yet known: how big that record is. Assumption: one record is enough.

## What the records do not give a guide

Every record here is **not tested in a tenant**, and each caveat says so. So all three guides are level 1 at best and carry the label "not tested". Two more gaps:

- The records state what the pages say. The click path in the portal (where to create the compliance policy, where to pick the grant control) is **not** in any record. The guide author reads the cited Learn pages for it, and the audit of the guide checks it again.
- `ca-authenticator-registration-docs-disagree` is a documented open conflict and is deliberately left out of the pilot.

## Not yet known

- Whether a friend or the first audience wants these three, or other first topics. This is a choice for the content owner, and the owner can change it.
- Whether a fresh independent audit will rate any of the 7 records higher than `unverified` once the guides are written.
