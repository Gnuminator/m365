# Baseline model: what a baseline item is

Task #500, area #140, epic #138. Options and a recommendation. Nothing here builds anything. The Checklist schema is old issue #32 (Guide and Checklist schemas and validator), which this note feeds and does not replace.

## What we need to decide

A baseline is a list of settings an admin should check in a tenant, each with the value we expect and why. The question is what one item holds and where its content comes from. The fields asked for in the task: setting, expected value, scope, severity, reason, record link.

Wrong advice is the worst failure here (the high impact records in `docs/design/audit-procedure.md` section 4 are the ones where a wrong claim could hurt an admin), so the model must make it hard to state an expected value that no audited record supports.

## Where the content can come from

| Option | What it is | Good | Catch |
| --- | --- | --- | --- |
| A. Our own list, built only from audited records | Each item points at one or more knowledge records that passed an independent audit. The item says what to check and which value the record supports | Every item has evidence and a source pin. We cannot publish a value nobody checked. Fits the verified rule (decision on what verified means) | Small at first. Only as wide as the audited records are. Slice 1 gives a handful of Conditional Access and compliance items |
| B. Follow the Microsoft security baselines | Use Microsoft's published baselines (for example the Intune security baselines and Secure Score recommendations) as the list, link to them, say what each is for | Official, wide, kept current by Microsoft | We would be restating Microsoft's list. Copying the text is a licence question. Settings and defaults change, so values go stale. Not yet known: the licence for the baseline setting lists and whether they are public as files we can pin |
| C. Map to CIS benchmarks | Items point at CIS control numbers | Well known to security engineers | The licence of CIS benchmark text is Not yet known and must be read before anything is copied. Assumption: the PDFs have use limits, and a mapping by number alone may still be fine. Not checked |

**Recommendation: A, with B as a cross reference.** An item is ours and stands on audited records. Where a Microsoft baseline covers the same setting, the item may carry a link to it in `related`, as a pointer and never as copied text. C is parked until someone reads the CIS terms. Reason: it is the only option where every expected value already has an independent check behind it, and it keeps the licence questions out of the way for now.

## The item

One baseline item. It maps onto the Checklist item shape already in `docs/design/content-model.md` section 3.2 (`{id, check, whyItMatters, howToCheck, good, bad, severity, guide}`), so there is no second format.

| Baseline field | Checklist item field | Rule |
| --- | --- | --- |
| setting | `check` | One setting or one condition, named as the portal or Graph names it |
| expected value | `good` | What a healthy tenant shows. `bad` says what an unhealthy one shows |
| scope | the Checklist's `scope` | Which tenant area the baseline reviews (for example Conditional Access). Not set per item |
| severity | `severity` | High, medium or low, with two slice 1 examples each. The scale itself is task #504 and is not set here |
| reason | `whyItMatters` | Plain words, one or two sentences |
| how to check, as a link | `guide` | The Guide or Recipe that shows how to check. Empty until it exists |
| record link | new field `records` | A list of `knowledge/<id>` references. Required. An item with no audited record cannot be published |

The one addition is `records`. Decision for #32: add it to the Checklist item schema and make the validator reject a published item whose records are not audited. Everything else already exists.

An item also keeps the caveat of its record. If the record says "not tested", the item says so under `bad` or `whyItMatters`, and shows the trust label of its weakest record. An item is never labelled higher than the record under it.

## Slice 1 examples

Both are written from the knowledge records of the first slice. Values are as far as the records support them, nothing more.

**Example 1: grant controls in one policy**
- setting: the grant controls of a Conditional Access policy that lists more than one control
- expected value (`good`): the admin knows whether the policy requires all selected controls or only one, because the default is all of them
- `bad`: a policy with several controls whose operator was never looked at
- reason: the default is AND, and the admin can choose that one control is enough. Assumption, not in the record: adding a second control may lock out users who meet only one
- severity: medium (Assumption, scale from #504 not final)
- records: `knowledge/ca-grant-controls-all-or-one`
- caveat carried over: stated on the grant controls page and not tested, and the list of controls changes over time

**Example 2: compliance policy before the compliant device requirement**
- setting: a Conditional Access policy that requires a compliant device
- expected value (`good`): an Intune compliance policy exists, at least one device is compliant, and the policy started in report-only mode
- `bad`: the requirement is on, but no compliance policy or no compliant device exists
- reason: the Entra page says to set the compliance policy up first. Users getting blocked without it is our reading, an Assumption
- severity: high (Assumption, because a lockout of everyone is possible, and because the record is only one warning box on one page)
- records: `knowledge/ca-compliant-device-needs-compliance-policy-first`
- caveat carried over: one page, not tested in a tenant

`howToCheck` is plain text. The `guide` field links the Guide or Recipe that shows how to check. The Guides for these two examples are among the pilot guides (task #34, picked by task #508) and do not exist yet, so `guide` stays empty and the item stays a draft until they do.

## Not yet known

- The licence terms of Microsoft's baseline setting lists and of CIS benchmarks, and whether we may link or map to them.
- Whether `records` should also allow `fact/` references, for items that rest on a Graph fact alone. Assumption: knowledge records only, because facts carry no judgment.
- The severity scale (#504) and the checklist file layout (#503). This note uses high, medium and low as a placeholder.
