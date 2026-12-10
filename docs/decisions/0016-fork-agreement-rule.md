# 0016: Fork agreement rule

Status: DECIDED autonomously on 2026-12-03 (tell-after tier), task #418. The owner can say "undo".
Tier: tell-after

## Decision

Text from a public fork of a retired Microsoft docs repo may be used only when at least two unrelated forks sit on the same commit, and records built on it carry `community` trust until we can show that the commit is a Microsoft sync commit. "Show" means an independent copy of the original repo that holds the same commit id (rule 3 below).

In plain words: two forks agreeing lets us start using the copy. It does not make the copy official. Only a match with something Microsoft controlled, or an archive of it, does that.

## The rule

1. **Entry condition (may we use it at all).** At least two forks, owned by different accounts that are not forks of each other's forks, have the same head commit id. The pin names the commit, the forks and the date checked. If this is not met, the fork copy is not used.
2. **Label while the entry condition is the only evidence.** Every record built on the copy has `trust: community`. It cannot be raised by reading the copy alone, matching the table in `docs/design/audit-procedure.md` section 3.
3. **What "show" means (how a fork copy leaves `community`).** One of these is recorded in the pin with the date and the tool used:
   - Software Heritage, or any other independent archive, holds a snapshot of the original repo `MicrosoftDocs/<repo>` that contains the same commit id; or
   - the original repo is still reachable from Microsoft and contains the commit id.

   A git commit id covers the content and the history before it, so the same id means the same text (Assumption: we rely on git's hash and do not consider deliberate hash collisions). What does **not** count: the commit message or author line saying "Microsoft sync" (a fork can fake that), a third party site that mirrors rendered Learn pages, or more forks agreeing (that is rule 1 again).
4. **After "show".** The pin changes to the source status of an official pinned source, recorded as `retired` with the last public commit. Records may then be audited up to `checked-against-docs` under the normal audit procedure, as for any pinned source.
5. **If forks disagree.** The newest commit that at least two unrelated forks share is the baseline. A fork with extra commits on top of a Microsoft sync commit is not used for that extra part. If no commit is shared by two unrelated forks, the fork copy is not used until someone resolves it, and the pin says `disagree`. Never pick a fork because it looks newest. Record the disagreement in the pin and in the area issue.

## Current state under this rule

| Copy | Entry condition (rule 1) | "Shown" (rule 3) | Label |
| --- | --- | --- | --- |
| memdocs at `4b5429d` | Met: six forks agree (`learn-retirement-routes.md`) | No. Software Heritage not tested, the sandbox blocks it | `community` |
| defender-docs at `3d56088` | Met: five forks agree | No, same reason | `community` |

Newer defender-docs forks exist (to 2026-09-21, not checked in depth). Under rule 5 they do not change the baseline unless two unrelated forks share that newer commit.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Entry bar for using a fork copy | Two unrelated forks on one commit | One fork is enough; or no fork use until Microsoft commit is shown | One fork can carry changes nobody sees. Waiting for a show would block Intune and Defender work for weeks, because the Software Heritage check needs the owner's computer |
| When trust can rise above `community` | Only after the commit id is found in an independent copy of the original | Rise after forks agree; or never | Agreement between forks proves they are alike, not that they match Microsoft. A matching commit id proves it |
| Wording conflict between the two earlier texts | One rule with two steps, entry and label | Keep both and let them disagree | `retiring-docs-angle.md` move 4 sets the entry bar, the task sketch sets the label bar. They answer different questions, so both stand once written as steps |

## Reason

Facts behind it: six unrelated memdocs forks and five unrelated defender-docs forks sit on one commit each (`docs/research/learn-retirement-routes.md`). Software Heritage and the Wayback Machine are not tested because the sandbox gets HTTP 403 (same note). Wrong admin advice is the worst failure here, so a copy that nobody has compared with Microsoft keeps the lowest label that still allows use.

Assumption: the head commits of these forks are Microsoft sync merges. Their authorship is only a hint, not proof, see rule 3.

## What this does not decide

- Whether Software Heritage actually holds `memdocs` or `defender-docs`. That is the optional lookup for the owner, still open.
- Licence handling of the fork text. That stays in `learn-snapshot-manifest.md` and the licence tasks.
- Newer forks of defender-docs. They are not adopted by this decision.

## Revisit on:

When the Software Heritage lookup for memdocs and defender-docs has been done, or when a third retired repo needs a fork copy, whichever comes first.
