# Review checklist (one page)

For the reviewer of a content pull request. Background: `docs/quality.md`. Full audit rules for knowledge records: `docs/design/audit-procedure.md`.

Before you start: you are not an author of this change, and you have the full 40 character head sha.

## Claims against sources

- [ ] Each factual claim names a source, and you opened it. Read the source first, then the claim.
- [ ] The claim says no more than the source. A missing caveat that changes the meaning is a finding.
- [ ] The source is an official or pinned one, or the item is labelled community knowledge.
- [ ] Anything you could not read is marked cannot-verify, not passed.

## Portal paths and commands

- [ ] Every portal path (menu names in order) matches the cited page, and the page is current for the product named.
- [ ] Every command and parameter appears in the cited reference. No invented switches.
- [ ] Anything that only works on one platform or licence says so.
- [ ] Nothing was run or tested unless the PR says where the evidence is.

## No copied text

- [ ] Wording is original. At most a short quote with credit. Long copied passages are reported as a licence risk, not fixed by you.
- [ ] Nothing was taken from the reference site's room or tool text.

## Hygiene

- [ ] No em or en dashes. No credentials, real tenant names or ids, or personal details.
- [ ] Unknowns are labelled Assumption or Not yet known.
- [ ] Only the paths the task lists are touched.

## Verdict

Post exactly one comment: `Review by <your session>: pass at <full sha>. Findings: none open.` or `Review by <your session>: not yet at <full sha>. Findings: <list, most serious first>.` Do not fix the change yourself.
