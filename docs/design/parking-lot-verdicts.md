# Parking lot verdicts

Task #382. Every idea in `docs/vision.md` section 7 gets one verdict, so "more" does not turn into silent scope. The owner can overturn any verdict. If this page and a decision record disagree, the decision record wins.

Verdicts:

- **Adopt**: worth doing, goes on the board under the epic named. Adopt means "schedule", not "build now".
- **Park**: not yet. The trigger says what would make it worth doing.
- **Reject**: not doing it as framed. The trigger says what would change that.

Facts used below come from the vision page, `docs/design/scope.md` and the decisions named. Anything not checked is marked Assumption or Not yet known. Costs are rough sizes in the board's S, M, L, and are Assumptions.

## Verdicts

| Item | Verdict | Reason (named fact) | Cost | What would change the verdict |
| --- | --- | --- | --- | --- |
| Coverage meter | **Adopt** | Issues #20, #35 and #71 already ask for it, and "all of Learn" cannot be tracked without a number | S to M | Not applicable, adopted |
| Source scorecard | **Park** | Needs a few weeks of measured lag from change tracking, and the collector is not built yet | M | Four weeks of change events exist |
| Exam maps | **Park** | Serves the second audience, which the vision ranks after working admins. Vision says not before coverage | M | The coverage meter exists and exam objective lists are pinned |
| Scenario library | **Park** | Depends on the owner's own stories and a curation rule for anonymising. Neither exists | M | The owner supplies stories, or a curation rule is decided |
| Tenant diff tool | **Park** (revive date unknown, the owner's call) | Signing in to a tenant is ask-first, and decision 0006 notes slice 1 compliance cannot be tested without a managed Windows device. A diff tool needs a tenant we do not have as a dependency | L | A tenant tier decision lets us read a tenant with read only access |
| Learning log for a friend | **Park** | Part of the tutor, which is "late" in the product ladder. Holds personal data, so needs a privacy rule first | M | The tutor is scheduled and a privacy rule is written |
| Public site | **Park** | Vision principle 7: nothing public without the owner's yes. Launch also waits on Microsoft terms and trademark reading (task #559) | L | Verified content exists, licence checks pass, the owner decides |
| Community error reports | **Reject** for now | Needs a public surface, which does not exist | M | A public site exists |
| Multi language | **Park** (revive date unknown, the owner's call) | Assumption: English first and only. Doubles every audit, and the audit capacity is the scarce thing | L | A named reader who needs another language |
| Video or gifs for guides | **Park** | Guides themselves are "later". Storage host not chosen | M | Guides exist and screenshots prove too weak |
| Other Microsoft clouds and regions | **Reject** | The scope is Microsoft only, and the vision says not every Microsoft cloud. Different endpoints would need separate sources and audits | L | A reader needs a sovereign cloud and a source exists for it |
| Research-agent view ("what changed that affects my baseline") | **Park** | Needs baselines and a change feed, neither built | M | Both exist |
| Source health page | **Adopt** | Comes with the source pin status field (PR 275, task #270). Retiring repos are a real, current problem (`docs/research/retiring-docs-angle.md`) | S | Not applicable, adopted |
| "Retired source" archive of facts | **Adopt** | The snapshot of retiring docs is already taken (learn-snapshot in project files, task area #81), so the value is time limited | M | Not applicable, adopted |
| Deprecation radar by tenant feature | **Park** | Needs the tenant diff, which is parked above | L | A tenant diff exists |
| Fact accuracy leaderboard per extractor | **Park** | Falls out of the audit work. No audit numbers yet | S | First audit batch has a recorded count |
| Exam objective to record mapping | **Park** | Duplicate of "Exam maps" above. Vision says do not start before the coverage meter | M | Same as Exam maps |
| "Why this is wrong" page (documented docs conflicts) | **Adopt** | Already happening: slice 1 found two Entra pages that disagree. It only needs a record type tag | S | Not applicable, adopted |
| Independent link checker for Learn on a home machine | **Reject** | A home machine is not a dependency by decision. Learn is blocked in the cloud sandbox, but pinned repo sources and public pages are used instead | S | Learn pages become a source we must read and no other route works |

## Count

19 rows: 4 adopt, 12 park, 3 reject. On 3 Dec 2026 the owner moved the tenant diff tool and multi language from reject to park ("they may become relevant in the future, even if they are not in the near future"). They keep their triggers and have no fixed revive date. "Exam objective to record mapping" duplicates "Exam maps", so they share one verdict.

## Notes

- "Adopt" does not create tasks. Whoever applies this page files them under the epics in `docs/design/backlog-map.md`.
- Rejected items stay on the vision page, marked Rejected, so nobody proposes them again without the trigger.
- Assumption: the coverage meter, source health page and "why this is wrong" page are cheap because their data already exists. Not checked by sizing the tasks.
