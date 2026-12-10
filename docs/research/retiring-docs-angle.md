# Retiring docs repos: our angle

Written 3 Dec 2026. The owner asked us to keep working on an angle for the deprecated Microsoft docs. This note says what is known, what it breaks in our plan, and what we do about it. Labels: **Verified** (we read it), **Reported** (a third party said it, Microsoft's own post body did not load), **Assumption**, **Not yet known**.

## What is known

| Fact | Label | Source |
| --- | --- | --- |
| Microsoft Learn announced on 23 Sept 2026 that most public product documentation repos will be moved to private management by end of December 2026 | Reported | Three articles read on 3 Dec (office365itpros, it-connect, ourcloudnetwork). The Microsoft post loaded metadata only |
| Repos are reviewed case by case. Open source projects, product source code and code sample repos are not affected | Reported | it-connect, office365itpros |
| Once a repo is removed, its history, pull requests and issues are no longer visible. Only forks remain accessible | Reported | it-connect |
| `defender-docs` returned 404 when logged out on 30 Sept | Reported | it-connect. Our own clone test could not reach it either (Verified, `s1-clone-test.md`) |
| `entra-docs` is still public. Contributions were switched off on 29 Oct | Reported, and the repo cloned for us on 3 Dec (Verified) | ourcloudnetwork, `learn-snapshot-manifest.md` |
| Which repos retire, exact dates, licence of already published content, and any replacement such as an export or API | Not stated by any page we read | |
| `memdocs` (Intune) and `defender-docs` are not reachable at the Microsoft address, but their text was saved from public forks pinned to Microsoft's own sync commits (memdocs `4b5429d`, defender-docs `3d56088`), docs under CC-BY-4.0 | Verified by the reviewer, see `learn-retirement-routes.md`. Not checked: that these are the last public commits of the originals | `learn-retirement-routes.md`, m365-docs PR 1 |

## What this breaks in our plan

1. **The free change feed is lost.** The plan said a `git diff` between two pins is a free change feed for repo sourced areas. A retired repo gives no new commits. Change tracking for those areas must use page change detection and the fast lane instead (issue #36).
2. **Pins can rot.** A source pin that points at a repo that later vanishes cannot be re-fetched. The pin record must say so and the snapshot becomes the only copy.
3. **Slice 2 and the Defender epic start from a frozen copy.** Decision 0006 assumed these repos were out of reach. The fork copy fixes the starting point, but it stops at early September and ages from there. Freshness for those areas comes from page watching and lookups.
4. **Entra is next.** Entra is public now but closed to contributions and could go private at the review. It is the best sourced area we have and the one at most risk of going dark.

## Angle: five moves

| # | Move | Why | Cost | Who |
| --- | --- | --- | --- | --- |
| 1 | **Snapshot first, extract second.** Everything still public that we depend on is snapshotted before extraction continues. Done for seven repos in the private repo `Gnuminator/m365-docs` (entra, powershell, azure-docs-powershell, azure-docs-cli, azure-docs, memdocs and defender-docs from forks), see `learn-snapshot-manifest.md`. Add `microsoft-365-docs`, `office-docs-powershell` and any other repo an epic needs the day that epic is scoped | The window is about four weeks. Text is small | Cheap, one session per repo | Us |
| 2 | **Pins record source state.** Add a field on the source pin record: `status` (live, closed to contributions, retired) and `lastSeenLive` date. A weekly check sets it | Lets a product or fact say "source retired, last verified on date" | Small schema change, needs a decision file | Us, tell-after tier |
| 3 | **Replace the git feed with page watching.** Weekly hash of the Learn pages our records cite (issue #36), plus the fast lane. Official page edits confirm | Keeps freshness for retired repos | Medium. Learn is blocked in the cloud sandbox, so it runs from Actions or the owner's computer (**Not yet known** whether Actions can reach Learn) | Us |
| 4 | **Forks are the route, with a rule.** Done for memdocs and defender-docs: several unrelated forks agree on one commit, which is good evidence they are unmodified (Verified in `learn-retirement-routes.md`). Rule (decision 0016): a fork copy is used only when at least two unrelated forks agree on the same commit and the pin says so, and its records carry `community` trust until the commit id is found in an independent copy of the original. Next best route is Software Heritage as an independent check, untested because the sandbox blocks it | Fills the gap for Intune and Defender | Low. Software Heritage test needs the owner's computer | Us, Software Heritage lookup by the owner (optional) |
| 5 | **Treat Learn lookups as the long run source for retired areas.** The Learn MCP connector and fetch give official text for lookup and verification, never stored as text. Records store the fact, URL, date and tool | Matches the licence rule we already have | Per fact cost, slower, trust label one step lower than bulk | Us |

## What we do not do

- We do not scrape the whole of Learn. The terms are personal and non-commercial (Verified, `knowledge-base-and-tools.md`).
- We do not use a fork copy unless unrelated forks agree on one commit and the pin says so. Until its commit id is shown in an independent copy of the original (decision 0016), its records carry community trust.
- We do not publish any snapshot text. It stays private until a launch decision (A24 in `scope.md`).

## Correction history

The first version of this note (3 Dec) called forks a lead only and advised against chasing them, because it had not seen the fork evidence. The routes note, `learn-retirement-routes.md`, showed forks are verified and already used, and the snapshot home (#81) is decided: `Gnuminator/m365-docs`. This note now follows that.

## What is left

1. Move 2 (source status field on pins) and move 3 (page watching) are the open build items, issues #105 and the change tracking epic #124.
2. Optional for the owner: test one Software Heritage lookup for `MicrosoftDocs/memdocs` and `defender-docs` from his computer (independent check of the forks).
3. The saved copy ages. Newer forks of defender-docs exist (to 2026-09-21), not checked in depth.
