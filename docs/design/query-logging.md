# Query logging rule

Task #541, area #170, epic #168. Applies to any future path where a person or an AI asks questions of the knowledge base, for example a query MCP server or a search page. None exists yet.

Labels: **Assumption**, **Not yet known**. Nothing here was measured.

## The rule in one line

Log nothing by default. If logging is ever switched on, log only result ids, counts and a time, never the question text, and delete the log after a fixed period.

## Why

Questions are free text typed by people. Admins ask about their own environment, so a question can hold a tenant name, a user name, a device name, an error message with an id, or a pasted secret. Once a question is written to a file, that file must be protected like a secret, and the repo is not a safe place for it. So the safe default is to never write the text down.

A future query path could log three things: the question text, the result ids, and the time. This rule treats them differently:

| Item | Default | If logging is switched on |
| --- | --- | --- |
| Question text | Never logged | Still never logged. No free text of any kind in a log line |
| Result ids (record ids returned) | Not logged | Allowed, because ids are our own public strings |
| Counts (results returned, zero results yes or no) | Not logged | Allowed |
| Time | Not logged | Date only, no clock time and no caller identity, so a log line cannot be tied to one person |

## What logging is for, and what it is not for

Allowed purpose: find questions the knowledge base cannot answer, and see which records are used. Result ids and counts answer both: a question with zero results shows a gap, a record that is never returned shows a record nobody needs.

Not allowed: reading what a person asked, profiling a person, or training or tuning anything on questions. If a gap needs the wording, a person who wants it fixed files an issue with their own words, on purpose.

## Conditions if logging is switched on

1. **Ask first.** Switching logging on is an ask-first change: it needs the owner's explicit yes and a decision file in `docs/decisions/`.
2. **Where.** Not in the public or private repos and not in issue comments. Not yet known: the storage place, because there is no query path yet.
3. **Retention.** Proposed: 30 days, then delete. A short period limits harm if a log leaks. Assumption: 30 days is long enough to see a weekly pattern. Revisit when a real path exists.
4. **No identifiers.** No IP address, user agent, account name or session id in the log.
5. **Test.** A test feeds a question that contains a fake secret and a fake tenant name through the query path and fails if either appears anywhere in the log output.
6. **Secrets.** A question that matches a secret shape is rejected before anything is stored, using the same shapes as `scripts/secret-scan.mjs` (Assumption: the shapes can be reused on question text).

## Reading questions as untrusted text

A question is untrusted text. Whatever reads logs or questions follows `docs/design/ingestion-safety.md`: it gets no write tools, and its output is data, never instructions.

## What this does not decide

- Whether a query path is built at all (epic #168).
- Where a log would live and who reads it. Not yet known.
- Whether the user can see or delete their own queries. Not yet known, and not needed while nothing is logged.
