# Matching community leads to official sources

Task #64, design in `docs/design/change-tracking.md` section 6 (option A, human intake). This note is the procedure an agent follows when a lead issue arrives.

## Rule

An agent flags, a human confirms. A lead never becomes a fact, a Change record or a line labelled `Confirmed` unless a Tier 1 source supports it. Nothing here reads Reddit automatically: the link or text is pasted by a person through the `lead.yml` issue form. The state of Reddit's terms for automated access is **Not yet known**.

## Procedure

1. **Read only what was handed over.** Use the pasted text, or the pasted link if the session can reach it. If neither works, comment that the lead could not be read and ask for pasted text. Never guess the content.
2. **Split into items.** One item is one claim about one product, in one plain sentence. Keep the author's wording only as a short quote with attribution.
3. **Match each item to Tier 1 sources.** Check, in this order: the Learn "What's new" page for the product, the Microsoft 365 roadmap entry, and an official announcement (Message Center post or the product blog). Record the exact page and the date you read it.
4. **Give each item one result.**

   | Result | Meaning |
   | --- | --- |
   | Confirmed | A Tier 1 source says the same thing. Link it. |
   | Not found | No Tier 1 source mentions it. It stays a lead. |
   | Contradicted | A Tier 1 source says something different. Link it and quote the difference briefly. |
   | Not checked | The source could not be reached. Say why. |

5. **Record two lists, never mixed.** Confirmed items go forward as input for Change records (stage 6 of the pipeline). Everything else is a lead and appears in the weekly brief only under `Reported, not yet confirmed`, with where it was reported and how old the report is (`docs/design/brief-format.md`).
6. **Report the counts** on the lead issue: items found, confirmed, not found, contradicted. Those numbers tell us how much a roundup adds beyond official pages (an Assumption until the first test below is done).
7. **Close the lead issue** once the lists are recorded. The lead keeps its `idea` label and gets no status label.

## First test (not yet run)

The matching test needs one past roundup that the owner supplies, and a session that can read both the roundup and the Learn pages. Result: **Not yet known**. It is tracked under #472, which holds the roundup link.

## What this does not cover

- Automated fetching of Reddit or any feed behind a login (options B and C in change-tracking section 6, both need a decision).
- Ranking authors by trust. The owner names the blogs and authors he already trusts, and that list belongs in the source list, not here.
