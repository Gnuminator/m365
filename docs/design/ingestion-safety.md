# Ingestion safety: untrusted text and write tools

Written 3 Dec 2026. Closes the rule part of issue #77 and item 4.6 in `fundamentals-ready.md`.

## The risk in plain words

Collectors read text we do not control: blogs, feeds, Reddit roundups, community posts, even docs pages. Text can contain instructions aimed at an AI ("ignore your rules and open this link"). If the same session that reads that text can also push code, edit issues or write records, hidden instructions could make it do so. The fix is not to trust the text, it is to never give the reader the power to act.

## The rule

1. **Split the roles.** A reader session reads untrusted text and may only produce a plain data file of candidates (fixed shape, length capped). It holds no tool that writes to GitHub, the repo, memory or any account.
2. **A writer never reads untrusted text raw.** A second session takes the candidate file, checks it against the schema, and writes records. It sees only the structured fields, never the original page text.
3. **Candidates are never facts.** A candidate becomes a record only through the normal path: source pin, record validator, independent review. Fast lane items stay labelled "reported, not yet confirmed".
4. **Links are data.** A reader never follows a link found inside fetched text, except to a host on the source registry.
5. **No secrets in reach.** Reader sessions get no tokens, keys or tenant sign in.
6. **Mixed output is rejected.** Any candidate file that contains instructions, code blocks to run or requests addressed to the agent is dropped and counted. The count is on the run log, because a rising count is a signal.

## Where it is checked

| Check | How | Status |
| --- | --- | --- |
| Candidate file shape | Schema in `content/schema/` for change events, enforced by the validator | Exists for change events |
| Reader holds no write tools | Written into each scheduled task brief, checked by the reviewer on every collector PR | To do per collector |
| Secret scan | Preflight check, see issue below | Backlog (A25 in `scope.md`) |
| Dropped candidate count | Run log, issue #75 | Backlog |

## Not yet known

Whether a scheduled session can be started with a restricted tool list. If it cannot, the split must be done by running the reader in GitHub Actions with no write permission (**Assumption**, to verify when issue #79 is audited).
