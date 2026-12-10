# Runbook: a pinned source turns retired

Task #414, area #106, epic #104. Read this the day a weekly check, a news item or a failed fetch says a repo we pinned is closed, private or gone. It follows the five moves in `docs/research/retiring-docs-angle.md` (section "Angle: five moves") and links to the pages that own each rule. It does not restate them. Where this page and a schema in `content/schema/` disagree, the schema wins.

Status: first version, 4 December 2026. **Not yet tested** on a real retirement. The only test so far is the paper drill at the end. Labels: **Verified** (read in a file or run), **Assumption**, **Not yet known**.

## What "retired" means here

The pin field `status` has three values (decision 0015, `docs/design/kb-record-format.md` section 4):

| Value | Meaning |
| --- | --- |
| `live` | Open as far as we know |
| `closed-to-contributions` | Still readable, but Microsoft stopped taking changes or announced it |
| `retired` | Gone or private. Only our pinned copy remains |

`lastSeenLive` is the last day we saw the repo publicly readable. After that day our snapshot is the only copy, so the snapshot (move 1) matters more than anything else on this page. Do step 1 first.

## The steps

Each step says what to do, who does it, and the existing issue or label it points at. No step here has a made up home. Where a home is missing, the step says so.

### 1. Check it is really gone

- Who: a worker on the weekly check (area #106, task #411, which needs the owner's go first), or whoever notices.
- Do: load the repo address twice, some hours apart, with `git ls-remote https://github.com/<owner>/<repo>` from the sandbox. A single failure proves nothing, because a blocked host looks the same. Also ask for a logged-out check from the owner's computer (issue #69 is where those results go).
- Result: write one of three things down, with the date and the tool: still live, closed to contributions (read, or only reported), or retired. Label each as Verified or Reported.
- If you can tell when it went private (a dated news item, a dated fork or archive page), write that date too. It bounds `lastSeenLive`.
- Not enough evidence: keep the old status and say so. Never write `retired` on a hunch. A wrong claim is the worst failure here.

### 2. Snapshot first (move 1)

- Who: a worker.
- Do: check that `Gnuminator/m365-docs` already holds the repo, with a row in its `MANIFEST.md`. If it does, stop here. If it does not and the repo is still readable, snapshot it now by `docs/runbooks/add-source.md` Part A step 4. If the repo is already gone, go to step 6 (fork route).
- Home: area #107 (snapshot the remaining public repos). Open the task as a child of #107 and epic #104.
- Never publish snapshot text. It stays private until a launch decision.

### 3. Update the pin (move 2)

- Who: a worker.
- Do: edit the pin in `content/kb/pins/<id>.json`. Set `status`, keep `lastSeenLive` at the last day we really saw it, and write in `notes` how we know and whether it was read or only reported. Do not change `commit`, `retrieved` or `licence`. Update `storage` to name the snapshot copy. Run `python3 content/validate_kb.py`.
- If the repo was never pinned: pinning is `docs/runbooks/add-source.md` Part A, with the fork evidence from step 6 in place of a live clone.
- Home: area #105 (the pin fields) and area #106 (the weekly check).

### 4. Mark the records that cite it

- Who: a worker, one task per area that has records on the pin.
- Do: find every record whose `sources` cite the pin. The pin id is in the source reference. Do not delete or retire a record because its source retired: the fact may still be right. What changes is that nobody can re-fetch the source to check it. Open one refresh task per area: re-check the facts that matter most against a Learn lookup (move 5), and set `reviewEveryDays` shorter for records that now depend on a frozen copy.
- Records that only matter for a feature the retired source described (a retired product) are retired by the normal procedure with `retiredBecause`. That is a separate decision per record.
- Home: the area issue of each affected area. Task shape and labels from `docs/runbooks/area-lifecycle.md` ("Task issue shape"): `status:ready`, the area's `priority:N`, `size:S` or `size:M`, first line `Part of #<area>, epic #<epic>.`.
- **Not yet known**: no record format field says "source frozen". Whether to add one is a decision for the owner of #105. Until then the pin status is the only marker.

### 5. Replace the git feed with page watching (move 3)

- Who: a worker.
- Do: for areas that relied on `git diff` between two pins, a retired repo gives no new commits. Switch those areas to Learn page hashing and the fast lane (issue #36, epic #124). Note in the area issue that its change feed changed.
- **Not yet known**: whether Actions can reach Learn (the sandbox cannot). Until that is known, page watching may only run from the owner's computer.

### 6. Fork route and Software Heritage (move 4)

- Who: a worker, with the owner for the Software Heritage lookup.
- Do: a fork copy is used only when at least two unrelated forks agree on the same commit and the pin says so (decision 0016). Its records carry `community` trust until the commit id is found in an independent copy of the original. Software Heritage is the independent check: task #416, area #109. Both need the owner's computer, because the sandbox gets HTTP 403 from them.
- Do not use third party sites that mirror rendered Learn pages.
- Home: area #109 (Software Heritage check and fork agreement rule).

### 7. Lookups as the long run source (move 5)

- Learn lookups give official text for checking a fact, never stored as text. A record stores the fact, URL, date and tool. The Learn connector is off for scheduled runs (decision D5), so this step is for interactive sessions or the owner's computer.

### 8. Tell the owner

- Who: the planner, from the run reports. A worker never edits the control settings or the epic labels (stop rules, "Never").
- Do: the worker that finds a retirement writes a `kind: risk` finding in its run report, naming the pin and the new status. The planner folds it into its `Status` comment on #593, which the coordinator puts in the daily brief.
- Open an issue labelled `needs-owner` only when a real decision is needed: a licence question, anything public, or a scope change. Put a recommendation in it.

## Do not

- Write `retired` without a dated check.
- Delete a record or a pin because the source went away.
- Change `commit` on a pin to point at a fork. A fork copy is a new pin with its own evidence.
- Scrape Learn to replace the repo. The terms are personal and non-commercial (`docs/research/retiring-docs-angle.md`, "What we do not do").
- Publish snapshot text.

## Paper drill: Intune (`memdocs`) and Defender (`defender-docs`)

Run on 4 December 2026 from the files named below, with no network calls. Both repos are already private at Microsoft, so this tests the steps against a retirement that has happened.

Facts used (all Verified in `docs/research/learn-retirement-routes.md` and `docs/research/learn-snapshot-manifest.md` unless marked): memdocs fork copy at commit `4b5429d` (2026-09-02), defender-docs fork copy at `3d56088` (2026-09-08), both saved in `Gnuminator/m365-docs`. Several unrelated forks agree on each commit. Defender returned 404 logged out on 30 Sept (Reported, it-connect).

| Step | Result for memdocs and defender-docs |
| --- | --- |
| 1. Check it is gone | Works for the "retired" value. Our own clone test could not reach either repo (`docs/research/s1-clone-test.md`). Gap: for memdocs nobody recorded the date it went private, only that it is unreachable now |
| 2. Snapshot | Already done for both. The step ends at "stop here". Works |
| 3. Update the pin | **Gap: there is no pin for either repo.** `content/kb/pins/` holds only entra-docs and two Graph pins. The step says to follow `add-source.md` Part A with fork evidence. That is the first thing a real run must do. For the `lastSeenLive` date: **Not yet known**. 2026-09-02 and 2026-09-08 are the dates of the last commits we saw, not days anyone saw the repo live, so they are the best lower bound, not a fact. The pin would say so in `notes`. The `status` value would be `retired` (Reported for defender-docs, Not yet known for memdocs beyond "not reachable now") |
| 4. Mark records | No record cites either repo today, so this step has nothing to do. The drill cannot test it. Gap: untested |
| 5. Page watching | Applies to both. Needs the page watching trial (#36). Blocked on whether Actions can reach Learn. Works as a pointer, nothing runs yet |
| 6. Fork route | This is what was done. The rule (decision 0016) is met for both. The Software Heritage check (#416) is still open, so the records would carry `community` trust. Works |
| 7. Lookups | Works as a pointer. Connector off for scheduled runs, so interactive only |
| 8. Tell the owner | Works. The drill shows a retirement that already happened needs no `needs-owner` issue, because the route was decided (0016). A new licence question would |

What the drill changed: step 3 now says what to do when no pin exists, and step 1 says to record when a repo went private if known. Two gaps stay open and are not fixed here: a missing "source frozen" field on records (step 4) and the missing pins for memdocs and defender-docs. Both belong to area #105 and area #107 and need their own tasks.
