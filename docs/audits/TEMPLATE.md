# Audit: <batch name or PR numbers>

<!--
Copy this file to docs/audits/<batch>-<YYYY-MM-DD>.md and fill it in.
Follows docs/design/audit-procedure.md section 6. If this template and that page disagree, the procedure wins.
No source text beyond a short quote with attribution. No credentials, tokens or real tenant names.
-->

## 1. Header

- **Batch:** PR numbers or record ids audited
- **Auditor session:** link to the session. It must not be the session that wrote the batch
- **Date:** YYYY-MM-DD
- **Commit of `main` audited:** full commit id
- **Sample size and drawing rule:** for example "6 of 20 records, 25 percent, drawn by id order of a shuffled list, plus every record above `unverified`". Write enough that a later reader can repeat it (audit-procedure.md section 4)
- **Time spent (optional):** read it with `date -u`, do not estimate

## 2. One block per audited record

Copy this block for each record.

### <record id>

- **Source read:** pin and path with lines, or external URL with the date read
- **What the source says (written before reading the claim):** short notes in your own words
- **Judgment:** one of ok, minor, cannot-verify, overstated label, unsupported, misleading, wrong (the most serious that applies, audit-procedure.md section 5)
- **Reasoning:** one or two sentences, with a source line reference

## 3. Counts

| Judgment | Records |
| --- | --- |
| ok | 0 |
| minor | 0 |
| cannot-verify | 0 |
| overstated label | 0 |
| unsupported | 0 |
| misleading | 0 |
| wrong | 0 |

## 4. Recommended label changes

One line per record, with the evidence behind it. The note recommends, it does not change the record. Write "None" if there are none.

- `<record id>`: from `<label>` to `<label>`, because <evidence read>

## 5. Not audited

Records outside the sample, said plainly. Write "None" if the whole batch was read.

## 6. Findings

Anything that may need a task. Mark each with one kind: **routine**, **discovery**, **contradiction**, **question** or **risk**. Write "None" if there are none.

- **<kind>:** what you found, and what you recommend
