# What a project session can reach

Result note for #331 (epic #279, issue #79). Written 2026-12-04, revised after review the same night.

This repo is going public, so the note is kept generic: categories of access, not tool names, variable names, account names or permission levels. The detailed list stays out of the repo. The owner can ask for it in the project chat.

## Short answer

The table was made from the inside of one manually started thread session. A **scheduled** session (planner, worker, reviewer) has not been listed yet. For scheduled sessions every row is **Assumption: the same as below**, and the issue's dry run (a scheduled session that only lists what it holds, never uses it) is **Not yet known**, still to do.

Why it matters: a session that reads untrusted text today holds, in the same session, several things that can write or act. `docs/design/ingestion-safety.md` rule 1 wants the reader role to hold none of them. Nothing enforces that yet. Hooks and permission rules in `.claude/` do not run in cloud threads (project notes), so the split cannot rely on them.

No secret, token value or tenant identifier is in this file.

## Table

| Kind of access | Can read | Can write | Evidence | Flag |
| --- | --- | --- | --- | --- |
| Source hosting for the three project repos | Yes | Yes: branches, pull requests, labels, comments | Verified in this session | **Write while reading text.** Issue text, PR comments and run reports are untrusted (README rule 8) and sit next to a credential that can write |
| Project memory folder | Yes | Yes | Verified from the tool description, not written for this note | **Write while reading text.** A hidden instruction could plant a false note that later sessions trust |
| Project shared folder | Yes | Yes (last write wins) | Verified: it exists. Not written for this note | Files from other threads and uploads are data, not instructions |
| The user's own computer (shell and file tools, one approved folder) | Yes | Yes | Verified that tools of this kind are offered. Not used | **Highest risk.** A shell on a real machine reachable from a session that reads web pages. Not yet known whether scheduled sessions get it. Recommendation: they should not |
| The user's browser (page reading and clicking tools) | Yes | Yes, acting with the user's own sign-ins | Verified that tools of this kind are offered. Not used | **Highest risk, with the item above** |
| Account and cloud connectors (documents, web hosting accounts, publishing pages) | Yes | Yes | Verified that connectors of this kind are offered. Not called. What each can change is Not yet known | **Write while reading text**, if present in scheduled sessions |
| Tools that manage sessions and scheduled tasks | Yes | Yes: create, change, delete | Verified that such tools are offered. Not used | Can change the autopilot itself. Should not be reachable from a reader role |
| Web access | Yes, most public hosts (the Learn site is blocked from here) | Not by design, but a request can still carry data out in a URL | Verified: Microsoft pages fetched, Learn refused | An injected link could make a session send data out. Keep URLs to what the task needs |
| Credential variables of unknown reach in the container | Not yet known | Not yet known | Verified only that some exist. Not used or tested | **Not yet known what they reach.** Ask the owner whether they are intended |
| Learn connector | Read only | No | Not present in this session. Notes say it is off for unattended runs | None while off |

## What could write while reading untrusted text

Every row marked "Write while reading text" or "Highest risk". A collector or any worker that reads web pages, feed items, issue bodies or run reports holds several of these in one session. Today this is by default, not by decision.

## Open questions

- Not yet known: the same table for a scheduled session. To do: a dry run that only lists categories of access and variable names (never values, never using them), then add a column.
- Not yet known: whether a scheduled task definition can remove access such as the computer and browser tools, or only project settings can.
- Not yet known: what the credential variables of unknown reach can do. Do not test them from a session that reads untrusted text.
- For issue #79 (separate bot identity): the facts needed are the permission level of the source hosting credential and whether a narrower one is possible. Kept out of this public note on purpose.
