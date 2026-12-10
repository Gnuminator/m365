# Audit: the 7 knowledge records from the first slice

Audited 3 Dec 2026 by an autopilot worker session that did not write the records (task #269, area #120, epic #119). Records written in PRs 97 and 98.

## Summary

**Right: 7. Partly wrong: 0. Wrong: 0. Cannot check: 0.** Accuracy on this sample after review: 7 of 7.

**Two numbers, not one.** The records audited here are the versions after the review on PR 98. At the first draft, 3 of the 7 had claims beyond their cited lines (an invented OR example in ca-grant-controls-all-or-one, report-only cited at the wrong lines, a Linux remark with no source) and two more needed wording fixes (PR 98 review, comment 7384880722). So: first draft 4 of 7 right, after review 7 of 7. For the accuracy tracking task, the first draft number is the one that measures the extractor, because 7 of 7 includes the reviewer's fixes.

Read this with the limits below, because 7 of 7 is a small sample and a narrow test.

## What was checked, and how

- Source text: the entra-docs snapshot in the project shared folder (`learn-snapshot/entra-docs.tar.gz`), unpacked and read directly. The two pages used are `docs/identity/conditional-access/concept-conditional-access-grant.md` (the grant page) and `docs/identity/conditional-access/policy-all-users-device-compliance.md` (the device compliance policy page).
- For each record: every cited line range was opened and checked to hold the text the record says it holds, then each part of the claim and the caveat was compared with that text.
- **Verified by the reviewer:** the archive is the pinned commit `670712f0`. The archive has no git metadata, so this worker could not confirm it from the archive itself. The independent reviewer on PR 273 compared the two pages in the archive byte for byte with the pinned commit and found them identical. The manifest (`docs/research/learn-snapshot-manifest.md`) also states that commit.
- **Not checked:** the live Learn pages (public pages and the connector were not used, see decision D5), any tenant behaviour (no record claims it, all say "not tested"), and the Graph fact records named in `basedOn` (separate task). Whether the pages themselves are correct is a different question from whether the records match the pages. This audit only tests the second.
- The cited line numbers were all exact. Counted from line 1 of each file, the ranges match the cited text.

## Results

| Record | Source page read (lines) | Verdict | What was wrong |
| --- | --- | --- | --- |
| ca-authenticator-registration-docs-disagree | grant page 98, policy page 55 | right | Nothing. Grant page line 98 says delegated use of `UserAuthenticationMethod.ReadWrite` by Authenticator is not blocked and the application permission is still checked. Policy page line 55 says ReadWrite "doesn't bypass" the check and does not say delegated or application. The record reports both accurately and keeps the open question open. |
| ca-compliant-device-does-not-block-enrollment | policy page 53 | right | Nothing. The note says the control "doesn't block Intune enrollment". The caveat that it is only a note and untested is fair. |
| ca-compliant-device-needs-compliance-policy-first | policy page 31, 47-50 | right | Nothing. Line 31 warns that without an Intune compliance policy the policy "won't function as intended" and to have at least one compliant device first. Lines 47-48 set the policy to report-only. The record marks "users get blocked" as an Assumption, which is correct, because the page does not say that. |
| ca-compliant-device-supported-platforms | grant page 78-85 | right | Nothing. Lines 84-85 list Windows 10+, iOS, Android, macOS and Linux Ubuntu registered with Entra and enrolled with Intune, and Edge InPrivate on Windows as noncompliant. Line 78 holds the non-Microsoft management note that the caveat mentions. |
| ca-device-code-flow-no-device-controls | grant page 106 | right | Nothing. The page says the managed device grant control and the device state condition are not supported with the device code flow, gives the reason, and points to MFA. The caveat that the page names the managed device control, so the reach is not fully known, is fair. |
| ca-grant-controls-all-or-one | grant page 46-51 | right | Nothing. Lines 48-49 give AND and OR, line 51 says all selected controls are required by default. |
| ca-hybrid-joined-supported-platforms | grant page 108-111 | right | Nothing. Lines 110-111 say domain-joined Windows down-level and current only, and Edge InPrivate is not treated as hybrid joined. The record labels its reading of the exclusions ("phones, Macs, cloud-only") as its own, which is honest. |

## Small observations, not errors

These are notes for whoever improves the records later. None changes a verdict, so none gets a follow-up task.

1. **Tension inside the grant page.** Line 78 says a non-Microsoft management system can mark Windows devices compliant, while line 84 says the control supports devices enrolled with Intune. The platform record already mentions the first in its caveat. Not yet known how the two fit together.
2. **Device code paragraph placement.** The device code statement sits inside the hybrid joined section of the grant page, but it speaks of the managed device control and the device state condition in general. The record reads it generally. That matches the wording, but the page structure could mean a narrower intent. Not yet known.
3. **Other grant page content not covered.** The page has a section on agent users (Preview) with different grant behaviour. No record covers it, and the platform record does not claim it does. If it matters for admins, it is a candidate for a new record, not a fix.

## What this does and does not show

- The audited versions are the ones after the review on PR 98. The extraction step alone (page text to reworded record, before review) was right on 4 of 7 first drafts. After review, the records are faithful to the text on 7 of 7, with the claims, caveats and Assumption labels all matching.
- It does not show that the pages are right, that the records are right in a tenant, or that the extractor would score 7 of 7 on harder pages. All 7 records came from two pages in one repo and are mostly plain statements, not subtle ones.
- Suggested for the accuracy tracking task (area #122): record this as one data point of 7 checks, one auditor, one source, text only, with both numbers: first draft 4 of 7, after review 7 of 7.

## Follow-ups

- Wrong or partly wrong records needing a task issue: none.
- Verification still wanted by the task: a second session spot checks two rows against the source (reviewer step).
