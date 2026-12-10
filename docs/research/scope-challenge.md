# Scope challenge: a cold read of the scope map

Task: issue #389 (epic #284, area #304). Labels used: **Verified** (I read it in the repo), **Assumption**, **Not yet known**.

## Who challenged

The challenger is an autopilot worker session, run on 3 Dec 2026 at 23:2x UTC. Independence check: `git log --format='%an %s' -- docs/design/scope.md docs/design/fundamentals-ready.md` shows seven commits by the author name "Claude". The git author name does not separate sessions, so git log alone cannot prove independence (see objection 8). What I can say: this session wrote neither file, and it read only `docs/design/scope.md` and `docs/design/fundamentals-ready.md` for the objections. The facts named below were checked in the repo afterwards, and each says where.

## Objections

### 1. fundamentals-ready.md says the autopilot runs with 2 workers, the settings say 4

Fact: `fundamentals-ready.md` item 6.4 says "the autopilot runs tonight with 2 workers under control issue #99". `docs/autopilot/settings.yml` has `max_workers_limit` of 4 and `docs/autopilot/README.md` lists four workers. Issue #99 is retired (decision 0019). **Verified.**
Suggestion: update item 6.4 and section 6a to the current numbers and point at `settings.yml`. A checklist that says "Done, running" with old numbers makes the other Done lines harder to trust.
Reply: **Accept.** Small fix in a follow-up task, outside this task's Touches.

### 2. The usage rule in 6.5 contradicts the stop rules

Fact: item 6.5 says "planner pauses at 80 percent of the weekly budget". `docs/autopilot/stop-rules.md` step 3 says workers keep going on `allowed_warning` (75 percent) and stop only on `rejected`, and that no readable percentage exists. **Verified.**
Suggestion: replace 6.5 with the real rule, or mark it Deferred until a percentage can be read. Right now one page says Done, the other says Not yet known.
Reply: **Accept.** Same follow-up as objection 1.

### 3. 6.2 says the merge bot refuses the operating model and CLAUDE.md, the project rules say it does not

Fact: `fundamentals-ready.md` 6.2 says the bot "refuses changes to the operating model, CLAUDE.md and workflows, which go to the owner". `CLAUDE.md` and README rule 3 say only the guardrail paths go to the owner and the operating model and CLAUDE.md are merged by the bot (decision 0011). **Verified.**
Suggestion: fix 6.2. A reader who trusts the checklist would expect the owner to be the gate where he is not.
Reply: **Accept.** Same follow-up.

### 4. Phase 1 depends on tooling that sits in later phases

Fact: in `scope.md` the first slice (phase 1) needs extraction (A5, phases 1 to 3) and audit (A7, "1 onward"), and A5 depends on A3 and A4. But the exit test for phase 1 is "records are real, audited, and accuracy is measured", and decision 0006 marked the first slice done on 3 Dec by hand. The map does not say which parts of A5 and A7 had to exist for that. Not yet known whether the same hand method scales to E2.
Suggestion: add one column or note "minimum for the slice" on A5 and A7, so phase 2 starts from what was really built and what was done by hand.
Reply: **Accept in part.** Add a short note in scope.md. Not a new area.

### 5. The knowledge epics E5 to E7 and E9 to E12 are ranked with no source check

Fact: section 4 gives E5, E6, E7 order 4 to 5 while their source status is "Not yet checked" and E9, E11, E12 are lookup only. E8 (Azure, order 3) is ranked above them with a known public source. Epic #412 ("List and check candidate public repos for epics E5 to E8") is still open and was not runnable from the cloud sandbox (comment on #409 says the same network limit applies). **Verified** for the open task, **Assumption** that the order survives the check.
Suggestion: state in scope.md that orders 4 and later are placeholders until #412 runs, and that the planner should not start E5 to E7 before it.
Reply: **Accept.** The planner already ranks groundwork first, so this costs nothing.

### 6. The owner's weak area (Azure) sits at order 3 with the weakest reviewer

Fact: `fundamentals-ready.md` 4.5 says the owner is weaker on Azure and labels are stricter there. `scope.md` puts E8 Azure at order 3, and the audit rule (A7) depends on an independent session, not on a human who can spot wrong facts. Azure has the largest repo set (azure-docs, 40 MB archive in the project shared folder).
Suggestion: before E8 starts, name how wrong Azure facts get caught: a bigger audit sample, or a cap on the trust label until a tenant test (A15, issue #29) exists.
Reply: **Accept.** Record as a condition on E8 in the epic body. Needs a recommendation from the planner, not a decision now.

### 7. A15 (lab and tenants) is a hard dependency of guides and recipes, but depends on an open the owner decision

Fact: A13 and A14 depend on A15, A15 depends on issue #29 ("Decide: create a Microsoft 365 developer tenant and a separate Azure subscription"), which is in the "Needs the owner" list. Meanwhile phase 4 products (A12 to A14, A18) assume tenant testing for the top trust level. Nothing in `scope.md` says what happens if #29 is never decided.
Suggestion: add a fallback line: products ship at "checked against docs" only, never "tested", and say so.
Reply: **Accept.** That fallback is already implied by the trust levels, so write it down.

### 8. Independence of "cold" sessions is not checkable by git author

Fact: all commits to both files list the same author name, "Claude". The task's own done test ("not an author of the two documents, check git log") cannot tell two Claude sessions apart. The PR attribution comment names the session link, but commits do not.
Suggestion: add the session link as a trailer line in commits, or require the challenger to record its session link in the document it produces, as done above. Without this the audit rule in A7 rests on trust.
Reply: **Accept in part.** The record-the-link rule is cheap and goes in the audit procedure (`docs/design/audit-procedure.md`) as a follow-up. A commit trailer rule would touch the operating model, so it is a separate idea for the owner.

## Not objected

Phases, the shape (sources, records, products, readers) and the Microsoft only scope look sound on a cold read, and the owner agreed them (decision 0009, 0012).

## Follow-ups

One small task covers objections 1 to 3 and 5 to 7 (edits to `scope.md` and `fundamentals-ready.md`). Objection 8 goes into the audit procedure. I did not edit either design document, because this task's Touches is only this file.
