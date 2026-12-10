# Area page: what a verified page contains

Task #498, area #139, epic #138. An area page is the reader-facing page for one product area (for example "Conditional Access concepts"). It is built from knowledge records, never written free hand. This page says which sections it has, where the trust label goes, how a source is cited and how the staleness line is worked out. It builds nothing. Nothing here is printed anywhere yet.

Status: **Proposed.** The owner has not decided. Labels: **Known** (read from a file in this repo), **Assumption**, **Not yet known**, **Proposed**.

It builds on `docs/design/kb-record-format.md` (records and the source reference in section 5), `docs/design/audit-procedure.md` (trust labels, section 3), `docs/design/content-model.md` (status lifecycle and the three reader labels, sections 4 and 5) and `docs/design/attribution.md` (credit wording, also Proposed). If this page disagrees with a schema in `content/schema/`, the schema wins. If it disagrees with the audit procedure about labels, the procedure wins.

## 1. The rule behind every section

A page says nothing that no record says. Every sentence of substance on it is a record's claim, reworded only to fit the page, and it carries that record's id, label and source. If a page needs a statement and no record exists, the missing piece is a task for a record, not a sentence on the page.

## 2. The sections, in order

| # | Section | What it holds | Where it comes from |
| --- | --- | --- | --- |
| 1 | **Title and one line** | What the area is, in one plain sentence | Written by hand, no claim in it. Anything that could be wrong goes in section 3 instead |
| 2 | **Status line** | Page label, last checked, next review, a stale banner when needed (section 5 below) | Computed from the records, never typed |
| 3 | **Key facts** | One entry per knowledge record: the claim, its label, its record id and its sources | The records' `claim`, `trust`, `id`, `sources` |
| 4 | **Caveats** | The caveat of every record in section 3, next to the fact it belongs to (not collected at the bottom only) | The records' `caveat` |
| 5 | **Related areas** | Links to other area pages, and to records that sit in another area | The records' `related` and `services` |
| 6 | **Sources and credit** | The credit text of each pin used, the licence, the link, what we changed | The pins, see section 4 below |

A page has at most one of each. The order is fixed so a reader knows where to look. Caveats stay beside their fact because a caveat read later, in another place, is a caveat not read.

Fields of a record that a page does not show: `basedOn`, `reviewEveryDays`, `authors`, `created`, `updated`. They stay in the record.

## 3. Where the trust label goes

- **Each key fact carries its own label, on the same line as the claim.** A label on the page only is not enough, because one page can mix records at different levels.
- **The page label in the status line is the lowest label of the records on it.** The order, lowest first: `unverified`, `community`, `checked-against-docs`, `tested-in-tenant`. **Proposed.** The audit procedure (section 3) lists the four labels without an order, and the content model (section 5) numbers community as level 3, after the other two. I put `community` below `checked-against-docs` because a community record rests on an outside source we only point at, while a checked record rests on a pinned official source an independent reader confirmed. `unverified` is lowest because nothing has been checked. If the owner prefers no order, the fallback is to show every label that occurs on the page and no single page label. A page with one unverified record is an unverified page either way.
- Reader wording comes from `content-model.md` section 5: **Checked against Microsoft docs**, **Tested in a tenant**, **Community knowledge, not verified**. **Proposed** for the label that content model does not name: **Unverified draft**, shown only in the private preview, because an unverified record cannot be `in-review` or `published` (`kb-record-format.md` section 7).
- A label is shown exactly as the record carries it. A page never raises a label, and it never shows a label without its date. For `checked-against-docs` and `tested-in-tenant` the date is `trust.checkedOn`.
- A record that is `retired` does not appear. A record that is `stale` appears with its banner (below).

## 4. Citation format

Each key fact ends with its sources, one per cited file, in this order:

> Source: `<pin id>` `<path>` lines `<lines>`, <what we changed>. [Page on Learn](<url>)

The parts come from the record's source reference (`kb-record-format.md` section 5):

- `<pin id>`, `<path>` and `<lines>` are the record's `pin`, `path` and `lines`. A reader or auditor can open the file at the pinned commit and find the passage.
- `<what we changed>` is `changes`: as-is, reworded, restructured or pointer-only. It is the "say what you changed" part of CC-BY.
- The link is the record's `url`, required on every source so credit always has a link.
- An `external` source (allowed only for `unverified` and `community` records) is shown as the title, the publisher and the date retrieved, with the link. It is never labelled as checked.

The page ends with a **Sources and credit** block, one entry per pin used, printed from the pin's `attribution` (`credit`, `sourceUrl`, `changeNotice`) with the licence wording from `docs/design/attribution.md`. Nothing is quoted beyond a short quote with attribution. **Not yet known:** the exact final wording, because `attribution.md` is Proposed and the owner decides it before anything is public.

## 5. The staleness line

The status line is computed, in this form:

> **Page label:** `<lowest label>` · **Last checked:** `<date or "not yet checked">` · **Next review:** `<date or "not scheduled">`

How each part is worked out (**Proposed**, to be tuned with real data):

- **Last checked** is the oldest `trust.checkedOn` of the records on the page. A page is only as fresh as its oldest record. If any record has no `checkedOn` (every `unverified` record), the value is "not yet checked".
- **Next review** is the earliest of `trust.nextReview` over the records. A record with no `nextReview` falls back to its `updated` date plus `reviewEveryDays`. If a record cannot give a date, the page says "not scheduled".
- **Stale banner.** When today is past the next review date, or any record is `stale`, the status line gets a banner above the key facts: "This page may be out of date. At least one fact was last checked on `<date>`." It stays until the records are refreshed and audited again, as `content-model.md` section 4 says.
- A page never shows a next review date in the future for a record whose source changed. Who tells the page that a source changed is the change tracking in `docs/design/change-tracking.md`. **Not yet known:** how that signal reaches the page, because no site or generator exists.

## 6. Example: Conditional Access concepts (slice 1)

Built by hand from the seven records `content/kb/knowledge/ca-*.json`, as they stand on `main` today. Every caveat is printed in full, as the rule in section 2 asks, so none of the records' limits is lost. Today all seven are `unverified` and `draft`, so this page **cannot be published**. It is an example of the form, and it shows honestly what an unverified page looks like. Once an audit gives a record a higher label, only that record's line changes.

---

**Conditional Access: device based controls**

How Conditional Access uses the state of a device (managed, compliant, hybrid joined) when an admin builds a policy.

> **Page label:** Unverified draft · **Last checked:** not yet checked · **Next review:** 90 days after the last update of the oldest record (the records carry no review date yet)

**Key facts**

1. **Several grant controls are combined with AND by default.** When an admin selects more than one grant control, all of them must be satisfied. The admin can choose that one of them is enough instead. `Unverified draft` · `knowledge/ca-grant-controls-all-or-one`
   Caveat: Stated on the grant controls page and not tested. The set of available controls changes over time. The list of control values in Graph is in the linked fact and may lag the portal.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/concept-conditional-access-grant.md` lines 46-51, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-grant)

2. **The compliant device requirement works only on certain platforms.** Windows 10 and later, iOS, Android, macOS and Ubuntu Linux, registered in Microsoft Entra ID and enrolled in Intune. On Windows, Edge in InPrivate mode counts as noncompliant. `Unverified draft` · `knowledge/ca-compliant-device-supported-platforms`
   Caveat: Supported platforms change as Microsoft adds them, so recheck the list on each review. The page also says a non-Microsoft device management system can mark Windows devices compliant, which this record does not cover. Not tested in a tenant.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/concept-conditional-access-grant.md` lines 78-85, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-grant)

3. **The hybrid joined requirement works only for domain joined Windows devices.** Phones, Macs and cloud-only joined Windows devices fall outside it, by our reading of the list. `Unverified draft` · `knowledge/ca-hybrid-joined-supported-platforms`
   Caveat: Stated on one Entra page and not tested. Phones, Macs and cloud-only joined Windows devices fall outside it according to this wording, which is our reading of the list and not a quote. Windows down-level support depends on the Windows version lifecycle, so the list may shrink.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/concept-conditional-access-grant.md` lines 108-111, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-grant)

4. **Create the Intune compliance policy first.** A policy that asks for a compliant device works as intended once a compliance policy exists and at least one device is compliant. Start the new policy in report-only mode. `Unverified draft` · `knowledge/ca-compliant-device-needs-compliance-policy-first`
   Caveat: This rests on one warning box in one Entra page. The page does not say what exactly happens without a compliance policy (our reading is that users get blocked, which is an Assumption). Not tested in a tenant. The wording may change when the page is updated.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/policy-all-users-device-compliance.md` lines 31 and 47-50, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/policy-all-users-device-compliance)

5. **A compliant device requirement does not stop new devices from enrolling.** `Unverified draft` · `knowledge/ca-compliant-device-does-not-block-enrollment`
   Caveat: Stated in a note on the Entra page, not tested. It says nothing about other enrollment paths or about apps that sign in during enrollment. Check in a tenant before relying on it for a rollout plan.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/policy-all-users-device-compliance.md` line 53, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/policy-all-users-device-compliance)

6. **Device based controls do not work with the device code sign-in flow.** Device state cannot be checked because the device showing the code is not the device signing in. The page points to multifactor authentication instead. `Unverified draft` · `knowledge/ca-device-code-flow-no-device-controls`
   Caveat: Stated on one Entra page and not tested. It names the managed device controls generally, so whether every device based condition is affected is Not yet known. Another page in the same folder covers blocking the device code flow, which may be the cleaner answer.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/concept-conditional-access-grant.md` line 106, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-grant)

7. **Open question: do two Entra pages disagree on Authenticator credential registration?** One page says the compliant device requirement does not block it for a delegated permission. The other says the access needed to register credentials does not bypass the check, without saying delegated or application. They may be consistent, or they may conflict. `Unverified draft` · `knowledge/ca-authenticator-registration-docs-disagree`
   Caveat: This is a possible documentation conflict, not a finding about behaviour. The right answer needs a tenant test or an answer from Microsoft. Do not build a rollout step on either statement until then. The conflict may disappear when one page is fixed.
   Source: `entra-docs-670712f0` `docs/identity/conditional-access/concept-conditional-access-grant.md` line 98 and `docs/identity/conditional-access/policy-all-users-device-compliance.md` line 55, reworded. [Page on Learn](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-grant)

**Related areas:** device compliance policies in Intune (no page yet), Conditional Access policy building (no page yet). **Not yet known:** whether those pages will exist as areas of their own.

**Sources and credit:** `entra-docs-670712f0`: Microsoft Entra documentation, copyright Microsoft Corporation, from MicrosoftDocs/entra-docs, read at commit `670712f0`. Statements were extracted into a structured form and reworded. This is not Microsoft's text. Not endorsed by Microsoft. Licence wording follows `docs/design/attribution.md` (Proposed). The pin notes that the repo's README says CC-BY-4.0 and its LICENSE file says MIT, and that disagreement is not resolved.

---

## 7. What this page does not decide

- The site, the layout and the look. A framework is deferred. This is the content of a page, not its design.
- How a page is generated. No generator exists. Today a page is built by hand, as the example was.
- The pass bar for audits, which sets when a record may carry a higher label (task #446).
- Whether area pages are public. That is a launch decision and stays with the owner.
