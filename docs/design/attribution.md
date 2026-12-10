# Attribution wording per licence

Status: **Proposed.** Issue #561, epic #181. Not legal advice. A lawyer has not looked at this (same limit as `docs/research/learn-retirement-routes.md`). The owner decides before anything goes public.

Labels: **Verified** (read from a file at the pinned commit), **Assumption**, **Not yet known**.

## What this page is for

Every Fact and Knowledge record points at a source pin (`docs/design/kb-record-format.md` sections 4 and 5). The pin holds the credit once. This page says what the wording on a page, export or tool must contain for each licence we have met so far, so a later site task can print it without guessing. Nothing here is printed anywhere yet.

## Licences found so far

Read on 3 Dec 2026 from the pinned commits (the three pins in `content/kb/pins/`).

| Pin | Repo | What the pinned files say (Verified) |
| --- | --- | --- |
| `entra-docs-670712f0` | `MicrosoftDocs/entra-docs` | README "Legal Notices": documentation and other content under the Creative Commons Attribution 4.0 International Public License, code under MIT. The `LICENSE` file at that commit holds MIT text (copyright Microsoft Corporation), so README and file disagree. The pin therefore says `other` |
| `graph-devx-content-787294` | `microsoftgraph/microsoft-graph-devx-content` | MIT, `LICENSE` copyright (c) 2020 Microsoft Graph |
| `msgraph-metadata-060cc9c1` | `microsoftgraph/msgraph-metadata` | MIT, `LICENSE` copyright (c) 2018 Microsoft Graph |

The README of entra-docs also says the licences give no right to use Microsoft names, logos or trademarks. That is a separate duty, covered under "Always add" below.

## Template 1: CC BY 4.0 (documentation text)

What CC BY 4.0 asks of someone who shares material (section 3(a), from memory of the licence text, **Assumption**: the legal code could not be fetched from this session, a reviewer should compare with `https://creativecommons.org/licenses/by/4.0/legalcode`): keep the creator's identification and copyright notice, a notice of the licence, a notice of the disclaimer, and a link to the material when reasonably practicable; say that you modified it and keep any earlier indication of changes; say the material is under the licence and give the licence link.

Wording, with the pin supplying the values in `[brackets]`:

> Based on [attribution.credit text: the named documentation and its copyright holder] ([attribution.sourceUrl]), licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). [attribution.changeNotice] Not endorsed by Microsoft.

Per pin, as it would read (entra-docs, documentation text):

> Based on Microsoft Entra documentation, copyright Microsoft Corporation (https://github.com/MicrosoftDocs/entra-docs), licensed under Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). Statements were extracted into a structured form and reworded. This is not Microsoft's text. Not endorsed by Microsoft.

Where it must appear: on every page or export that carries anything derived from that pin, next to the derived text, not only on a credits page (Assumption: "reasonably practicable" reads that way, to settle in the launch checklist). The link to the exact page uses the record's own `source.url`.

## Template 2: MIT (code and data files)

What MIT asks: the copyright notice and the permission notice must be included in all copies or substantial portions. Verified from the pinned `LICENSE` files above.

Wording:

> Contains data from [repo] ([sourceUrl]), copyright [year and holder as in the LICENSE file], used under the MIT License. [changeNotice] Not endorsed by Microsoft.

Per pin (msgraph-metadata):

> Contains data from microsoftgraph/msgraph-metadata (https://github.com/microsoftgraph/msgraph-metadata), copyright (c) 2018 Microsoft Graph, used under the MIT License. Values were extracted into a structured form and reworded. This is not Microsoft's file. Not endorsed by Microsoft.

The devx-content pin reads the same with its own repo, link and year 2020.

Open point: our records hold short extracted values and reworded statements, not whole copies. Whether that is a "substantial portion" that triggers the notice is Not yet known. The safe default, which this page follows, is to print the notice anyway, and to keep the full MIT text in one `NOTICE` or credits page (a later task, see the automatic credits rule under epic #181).

## Template 3: a pin with mixed or unclear licence (like entra-docs)

When README and `LICENSE` disagree, print both facts and stay on the safe side: use the stricter duty (Template 1 wording, which includes the licence link and the change notice) and name the other licence in the credits page. Do not pick one and drop the other. The pin keeps `licenceCheck` at `read` only when someone has read the file at the pinned commit, as here.

A pin with `licence: not-yet-known` prints nothing and is not relied on (rule already in `kb-record-format.md` section 4).

## Always add

1. "Not endorsed by Microsoft" and no Microsoft logo or product mark used as our own branding. Product names are used only to say what the text is about (nominative use, Assumption). The separate reading of Microsoft's trademark and brand guidelines is its own task under epic #181.
2. The disclaimer set (no warranty, check against Microsoft's current documentation) is its own task, not written here.
3. A change notice. Because every record is reworded, the pin's `changeNotice` always applies. If a record ever copies text as is (`changes: as-is`), the notice must say so instead.

## Not yet known

- Whether publishing reworded statements needs the notice at all (see the MIT open point). We print it regardless.
- Wording for Learn pages used as lookup only. We store no Learn text, so there is nothing to credit beyond the link (Assumption, from `docs/research/retiring-docs-angle.md`).
- Licences of the repos still to be pinned (epics E5 to E8). Add one template per new licence when the licence reading checklist (task #415) has been applied.
