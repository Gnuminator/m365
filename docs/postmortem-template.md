# Postmortem template

Use after any unattended run goes wrong. Describe the step that failed, never who. Mark anything unchecked as Assumption or Not yet known.
```
Title:
What happened:
Impact:
Timeline (UTC):
Cause:
What stopped it:
Change made:
Rule or check added:
```

## Example: the control issue fell toward the edge of the snapshot (3 Dec 2026)

- Title: Board snapshot read only the newest 500 open items
- What happened: `scripts/autopilot/tick.mjs` paged five times at 100 per page. Control issue #99 sat at position 474 of 536 open items.
- Impact: none yet. About 26 more open items would have pushed #99 out. Every session would then see "control issue missing" and end quietly (Verified in the whole project review, H1).
- Timeline: 19:46 review found it. 19:49 fix committed (PR 591).
- Cause: the script took the newest items and assumed the control issue stayed among them. No test used a long board.
- What stopped it: a skeptic review session that read the script and counted the open items.
- Change made: fetch #99 and the work plan by number, page until empty, fail closed at the 5000 item limit.
- Rule or check added: `tests/autopilot-tick.test.mjs` finds the control issue however many items are open.
