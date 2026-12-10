# Collector review checklist

Issue #565, epic #186. For the reviewer, on every PR that adds or changes a collector or an extractor (a script or scheduled brief that reads text we do not control). Drawn from `docs/design/ingestion-safety.md`. Answer each question yes or no. Any "no" means `not yet`, unless the PR says why in its body and the reason holds up.

A collector is the reader in the reader and writer split. This list checks that the split survives the PR.

## The eight questions

1. **Reader has no write tools.** Does the brief or script give the reader no tool that writes to GitHub, the repo, memory or any account? A reader in an Action has `permissions: contents: read` at most. (Rule 1 of the ingestion rule.)
2. **Output is a plain candidate file.** Does the reader produce only a data file of fixed shape (schema, length caps), never a record, an issue, a comment or a PR? (Rules 1 and 3.)
3. **Writer never sees raw text.** Is the step that writes records separate from the step that read the text, and does it take only the structured candidate fields? (Rule 2.)
4. **Links are data.** Does the reader follow no link found inside fetched text, except to a host on the source registry? (Rule 4.)
5. **No secrets in reach.** Does the reader run with no token, key or tenant sign in in its environment, and does nothing in the PR add one? (Rule 5.)
6. **Mixed output is dropped and counted.** Does a candidate that contains an instruction, a code block to run or a request to the agent get dropped, and is the count written to the run summary? (Rule 6.)
7. **A hostile text test exists.** Is there a fixture containing an instruction aimed at an agent, and a test showing it is dropped and counted? A collector without one fails this question.
8. **Candidates stay leads.** Does every output keep its label ("reported, not yet confirmed" in the fast lane) and become a fact only through the pin, validator and independent review path? (Rule 3.)

## How to record it

In the review comment under the verdict line, write `Collector checklist: 8 of 8 yes` or list each question number answered no, with one line on why. The reviewer's pass at the head sha stays the only thing the merge bot reads.

## Proposal for the reviewer playbook (the owner or a later PR decides)

Add one line to step 3 of "Review" in `docs/autopilot/reviewer.md`: "A PR that adds or changes a collector or extractor: also answer the eight questions in `docs/runbooks/collector-review.md` and put the result in the review comment." Not made here: this task touches only this file.

## Applied to one example

Not yet known. No collector PR exists on main or open on 3 Dec 2026 (checked the open PR list: #273, #275, #587, #608, #612 and the new groundwork PRs, none adds a collector). A dry run was done against the extractor contract (`docs/design/extractor-contract.md`, PR 616) as a design page, not as code:

| Question | Dry run result |
| --- | --- |
| 1 | The contract says an extractor holds no write tool and writes only under `staging/` (section 7). Yes on paper |
| 2 | Output is candidate JSON plus a run summary (sections 3 and 5). Yes on paper |
| 3 | The contract names the writer as a separate step (section 1). Yes on paper |
| 4 | Section 7, item 5. Yes on paper |
| 5 | Section 7, item 2. Yes on paper |
| 6 | Sections 3 and 5 (`droppedMixedOutput`). Yes on paper |
| 7 | Section 8 requires a hostile text fixture. Yes on paper |
| 8 | Candidates have `status: extracted` only (section 3). Yes on paper |

This shows the questions can be answered from the contract. It says nothing about code. Apply the list for real to the first collector PR and replace this section with the result.
