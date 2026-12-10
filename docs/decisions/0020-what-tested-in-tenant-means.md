# 0020: What "tested in a tenant" means

Status: DECIDED on 2026-12-05 (the owner accepted it as written, by tapping "Accept as written" on a decision card in the project thread). It was written for task #447 (epic #119) as an autonomous, tell-after proposal. The owner can still change any row.
Tier: tell-after

## Decision

A record may carry the label `tested-in-tenant` only when someone other than its author followed the written steps in a demo or lab tenant, saw the behaviour the claim describes, and recorded it as a `tests` entry that is still inside its validity window. In plain words: the test must show what the claim says, not just that a setting exists.

## What is tested

| Kind of claim | What the test must show |
| --- | --- |
| Where a setting is, what it is called, which menu path | The setting is present at that path in the current portal (setting present is enough) |
| What a setting does, or how two settings combine | The behaviour is observed (for example a sign-in succeeds or is blocked), and the setting is present as described. Both are needed |
| A claim with a caveat ("does not apply when...") | One run in the case the claim covers, and one run in the case the caveat names. Otherwise the label covers only the first |

The test covers the claim as worded, as in `docs/design/audit-procedure.md` section 3. A claim that says more than the test showed keeps the label `checked-against-docs`.

## Evidence kept

- The `tests` entry in the record: `date`, `tenantRef` (a nickname such as `demo-tenant-1`), `result` (pass, fail, partial) and `note`. This fits the existing schema (`content/schema/knowledge.schema.json`), so no schema change is needed now.
- The `note` follows one shape: `Followed: <steps as written>. Saw: <what happened>. Build: <portal or tool version, as shown on the day>.` The record's `uiNote` repeats the build.
- JSON output only with every id removed, as in `docs/design/tenant-evidence.md`. No screenshots, no tenant ids, domains, real user names or device names. Redaction rules are in that file, and `tests/tenant-evidence.test.mjs` checks the common shapes.
- **Open conflict:** `docs/design/content-model.md` sections 7 and 8 allow redacted screenshots from a demo tenant as Media. `docs/design/tenant-evidence.md` (task #513) says no screenshots are kept. This decision does not settle Media. It only says a `tests` note never relies on a screenshot.

## Who may run it

- A person or session that is not an author of the record (the `authors` field). Following your own steps from memory proves little.
- Only in a demo or lab tenant, never a production tenant. The test follows only the written steps. A step that fails is fixed and the test is run again.
- The auditor does not run the test. The auditor reads the entry and checks it still matches the claim, as the audit procedure already says.

## How long a test stays valid

A test stops counting at the earliest of:

1. the record's `nextReview` date (`reviewEveryDays` after the check, 90 days for portal paths and click steps, 180 for concepts, both Assumptions from the record format);
2. an edit to the claim, which sends the record back to `in-review`;
3. a change event on a service the record covers that touches the same setting.

When it stops counting the record falls back to `checked-against-docs` and is marked stale, not deleted. A new test restores the label.

## Worked example: Conditional Access slice

Record `ca-grant-controls-all-or-one`: "Several grant controls in one policy are combined with AND by default. The admin can instead choose that one of the selected controls is enough." It is `unverified` today, and its caveat says "not tested". This is an illustration, not a real run.

1. Kind of claim: behaviour, with a second case (the "one of" option). So it needs two runs.
2. Run 1, in a demo tenant, with a test user and a policy set to report-only: select two grant controls with the default combine option, sign in as the test user satisfying only one, read the sign-in log. Expected by the claim: the policy would not be satisfied.
3. Run 2: switch to "require one of the selected controls", repeat. Expected: satisfied.
4. The entry would read: `date` the day of the run, `tenantRef` `demo-tenant-1`, `result` pass, `note` "Followed: the two runs above. Saw: report-only result not satisfied with one control under the default, satisfied under require one. Build: Entra admin center as shown on the day."
5. `nextReview` is 180 days later (the record's `reviewEveryDays`). The runner is not in `authors`.

Not run, because no demo tenant is confirmed yet (**Not yet known**: when it arrives, and its licences). Compliance policy records in the same slice cannot be tested without a managed Windows device, as decision tasks under epic #152 already note.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Setting present vs behaviour | Depends on the claim, table above | Always require behaviour | Menu path claims would need a sign-in test for no gain |
| Who runs it | Not an author | The author | The audit procedure already treats the author as not independent |
| Validity | Earliest of three triggers | Fixed 12 months | Portal screens change faster than that |
| Screenshots as evidence | None in `tests` | Allow redacted ones | Decision for #513 and open conflict above |

## What this does not decide

- Whether Media screenshots are allowed (open conflict above).
- Which tenant and licences exist.
- Optional schema additions, such as `ranBy` and a `uiVersion` field in the `tests` entry. Not needed to meet this definition. A follow-up task can add them if the note shape proves too loose.

## Revisit on:

After the first five records have a real `tests` entry, or when the demo tenant arrives, whichever comes first.
