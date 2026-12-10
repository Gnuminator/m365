# Weekly change brief: format

Task #485, area #131, epic #130. Source design: `docs/design/change-tracking.md` section 1 (what the owner gets) and section 3 (the pipeline). The daily brief to the owner (150 words, sent by the coordinator) is a different thing and is not defined here.

A worked example is in `docs/design/brief-fixture-week.md`. Built by hand once, before anything is generated or scheduled.

## What the brief is for

A working admin or security engineer reads it in about two minutes and knows: what changed and is solid, what is only reported, what is going away, and what must be done by a date. It never presents an unconfirmed item as fact.

## Length

About 400 words (**Assumption**, based on roughly 200 words a minute for careful reading). The fixture is the test: if it does not fit, the format is cut, not the reading time stretched.

## Sections, in this order

1. **Action list.** Only items where something must be done by a date. Sorted by date, soonest first. Each line: what to do, the date, the source link. If no date is known, the line says `Date: Not yet known` and stays here only if the action is certain.
2. **Confirmed.** Changes supported by a Tier 1 source: a Learn page, a roadmap entry whose status is Launched, or an official announcement (change-tracking stage 6). Each line ends with the label `Confirmed` and the source that confirms it.
3. **Reported, not yet confirmed.** Leads from blogs, community roundups, or roadmap entries that are only planned. Each line ends with the label `Reported, not yet confirmed` and says where it was reported and how old that report is. A lead stays here until a Tier 1 source supports it, or is dropped.
4. **Deprecations.** Everything retiring or removed, with the date or `Date: Not yet known`, what replaces it if known, and the source.

If a section has nothing, write `Nothing this week.` Do not delete the heading, so a reader can tell empty from missing.

## Rules for every item

- One to two sentences, plain words, no marketing language.
- Product name first, then what changed.
- A source link on every item. No link, no item.
- Exactly one label from `Confirmed` or `Reported, not yet confirmed`. Anything else is not a label we use.
- Dates are written in full, like 15 December 2026. A date the source gives only as a month is written as the month, and the feed's wording (for example `GA date: February CY2027`) is kept in the source note, not reinterpreted.
- Where the source looks stale, wrong or odd (a planned date already passed with the status unchanged, a withdrawn roadmap item), say so in the item. Do not silently smooth it over.
- Scope tags for the first brief: device configuration, device compliance, endpoint security and the Conditional Access link to compliance (change-tracking section 6, set by our judgment). Adjacent items may appear, marked as adjacent, when they matter to admins.

## Header and footer

Header: week covered (dates, UTC), generation date, and which sources were read. Footer: the sources that could not be read this week, so a gap is visible. **Not yet known**: how the generated version will be stored and sent. This format only fixes the shape.

## Not decided here

- How items are collected, matched and verified (change-tracking sections 3 and 4).
- The Change Event record shape (`docs/design/kb-record-format.md` wins on shape).
- Delivery to the owner.
