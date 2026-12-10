# Guide brief: what a worker needs to write a guide

Task #506, area #146, epic #145. A guide is a step by step page that changes something in an admin portal. A worker writes it from a brief, never from a title alone. This page says what the brief contains, what the worker must hand back, and shows one filled in brief. It builds nothing.

Status: **Proposed.** The owner has not decided. Labels: **Known** (read in this repo), **Assumption**, **Not yet known**, **Proposed**.

It builds on `docs/design/content-model.md` (the Guide fields in section 3.2, the trust levels in section 5, the agent lanes in section 9.1 and the guardrails in section 9.3), `docs/design/kb-record-format.md` (record ids, `type/id`) and `docs/design/room-method.md` (the room brief is the model for this one: the brief names the goal and the facts before any text is written). If this page disagrees with `content-model.md`, that page wins.

## 1. Why a brief

A guide that changes settings is where wrong advice does the most harm: a wrong step can lock admins out or delete data (`content-model.md` section 9.3). The brief makes the worker start from records that were checked, say up front what was not checked, and say how the result is cleaned up. A worker that finds a missing fact writes a gap with an open question. It does not guess.

## 2. What the brief contains

One brief per guide, written as the body of a task issue. Every part is required. "None" and "Not yet known" are allowed answers. An empty part is not.

| # | Part | What it says |
| --- | --- | --- |
| 1 | **Working title and goal** | The outcome in one line, as in the Guide field `goal` ("Require a compliant device, reported first, then enforced") |
| 2 | **Services and portal** | One or more ids from `content/vocab/services.json`, and the portal (`entra`, `intune`, `defender`, `purview`, `azure-portal`, `teams-admin`, `exchange-admin`, `m365-admin`) |
| 3 | **Inputs** | What the worker reads: the Microsoft pages or pinned files to start from (pin id and path, as in a record source), and the area issue and epic. Nothing outside this list is used as a source without saying so |
| 4 | **Records relied on** | The knowledge and fact records the guide stands on, written `knowledge/<id>` or `fact/<id>`, each with its trust label as it is today. Every claim in a step must trace to one of these or to a written gap. If a needed record does not exist, the brief says "missing" and the worker opens a task for the record first, it does not write the claim on the page |
| 5 | **Prerequisites** | Roles, licences and things that must already exist, each as what and why (the Guide field `prerequisites`). Licence assumptions are labelled Known or Assumption |
| 6 | **Test environment** | Where the steps can be followed and what that environment must have. The safe test environment rules are task #509 (open at the time of writing, so this part says "per #509 once written" until it merges). Never a production tenant, never a real tenant name, id or user (`docs/design/tenant-evidence.md`). Content uses the fictional Contoso names |
| 7 | **Expected result** | What the reader sees when it worked, and how they prove it (the Guide fields `expect` per step and `verifyIt`). Written as something observable, not "it works" |
| 8 | **Risks and undo** | What can go wrong (lock yourself out, cost, data loss) and how to reverse the change. Required for a guide that changes something. The risks come from the records' caveats, not from memory |
| 9 | **Clean-up** | What the reader removes afterwards when the guide created something for the exercise. The clean-up procedure template is task #510 (open), so until it merges the brief writes the clean-up in plain steps. "Nothing to clean up" is a valid answer for a guide that only makes the intended change |
| 10 | **Target trust level** | Level 1 (checked against Microsoft docs) or Level 2 (also tested in a tenant), by `content-model.md` section 5. A guide cannot reach Level 2 without a tenant. Until one exists the brief says Level 1 and screenshots are deferred, not faked |
| 11 | **Review date** | `reviewEveryDays`. Default for a guide is 90 days (`content-model.md` section 6, Assumption to be tuned with real data). The brief gives the first review date in the form "90 days after merge" |
| 12 | **Out of scope** | What the guide does not cover, so the worker does not widen it |
| 13 | **Touches** | The paths the worker edits, so two workers never collide (`content/guides/<id>/` once guides exist) |

## 3. What the worker hands back

The worker does not decide the guide is done. The brief's "Done when" is checkable:

- every step has `do`, `where` and `expect`, and the click path `where` is written as text;
- every claim is traced to a record id in the brief, and any claim that is not is written as a gap with an open question;
- the guide has `undo`, `risks` and `verifyIt`;
- no secret, tenant id, real user or screenshot with ids in it (`tenant-evidence.md`);
- no em or en dashes, and the validator for guides passes once it exists;
- a draft PR, status `draft`, with the brief's parts listed in the PR body and what the worker did not check.

A different session audits the PR. It follows `docs/runbooks/audit.md` and may not be an author of the guide (`docs/design/audit-procedure.md` section 1). The audit decides Level 1. Only a recorded test run decides Level 2. A guide never raises its own label.

## 4. What does not exist yet

- **Known:** there is no guide schema or validator in `content/schema/` today. The Guide fields in `content-model.md` section 3.2 are the shape, and a schema is a later task. The brief therefore cannot be machine checked yet.
- **Not yet known:** when the demo tenant arrives and which licences it includes (`content-model.md` section 8). Until then no guide can be Level 2.
- **Not yet known:** the final service ids a guide may use. `content/vocab/services.json` has 60 services, but the schema enum in `content/schema/common.schema.json` still lists the older 13, so a record outside them fails the schema.

## 5. Example brief (filled in)

This is an example of the form. It is not a task, and nothing here has been checked beyond what the cited records say. The records are real files in `content/kb/knowledge/`. All of them are `unverified` today, so a guide built from them could only be a `draft`.

**1. Working title and goal.** Require a compliant device with Conditional Access, report-only first. The reader ends with a policy that reports which sign-ins would be blocked, and a clear step before it is enforced.

**2. Services and portal.** `entra-conditional-access`, `intune`. Portal: `entra`.

**3. Inputs.** Pin `entra-docs-670712f0`, `docs/identity/conditional-access/policy-all-users-device-compliance.md` and `docs/identity/conditional-access/concept-conditional-access-grant.md`. Area and epic: to be named by the task.

**4. Records relied on.**
- `knowledge/ca-compliant-device-needs-compliance-policy-first` (unverified): create the Intune compliance policy before the Conditional Access policy, start report-only.
- `knowledge/ca-compliant-device-supported-platforms` (unverified): which platforms the requirement works on.
- `knowledge/ca-grant-controls-all-or-one` (unverified): several grant controls combine with AND by default.
- `knowledge/ca-compliant-device-does-not-block-enrollment` (unverified): new devices can still enroll.
- Missing: what a reader sees in the sign-in logs for report-only results. No record states it, so the worker opens a task for that record and writes this step as a gap.

**5. Prerequisites.** A role that can create Conditional Access policies (Assumption: not stated in the records, the worker checks the pinned page). An Intune licence and at least one compliant device, because the record says the policy only works as intended once one exists. Licence names: Not yet known.

**6. Test environment.** Per #509 once written. A demo tenant with Intune and one enrolled test device. Not yet known: when it exists.

**7. Expected result.** The policy appears in the policy list in report-only mode, and a sign-in from a test device shows the policy result as it would apply. The reader proves it by reading that result, not by being blocked.

**8. Risks and undo.** Risk: enforcing the policy before any device is compliant. The record's reading is that users get blocked, labelled Assumption. Undo: set the policy back to report-only, or off.

**9. Clean-up.** Delete the test policy and the test compliance policy in the demo tenant. Wording follows the clean-up template when #510 has merged.

**10. Target trust level.** Level 1. Level 2 once a tenant exists.

**11. Review date.** 90 days after merge.

**12. Out of scope.** Other grant controls, the device code flow (see `knowledge/ca-device-code-flow-no-device-controls`), Authenticator registration (see `knowledge/ca-authenticator-registration-docs-disagree`, an open documentation question).

**13. Touches.** `content/guides/ca-require-compliant-device/`.
