# M365

One hub for everything Microsoft: escape rooms, guides, tools. See README.md.

Shared how-we-work rules: Gnuminator/claude-workspace, `docs/operating-model.md` and `docs/board.md`. Read them first (attach that repo to the session if it is missing). Project specifics are in `docs/operating-model.md` here.

Standing rules:
- Edit tool only for source changes. No sed or scripted edits.
- Run `npm run preflight` before every push. Open a draft PR early. Never merge your own PR, and do not merge by hand at all: when CI is green and the independent review passes at the current head sha, add the label `ready-to-merge` and the merge bot merges. Only PRs that touch the guardrail paths (list in `docs/autopilot/README.md` rule 3: workflows and actions, `.claude/`, the secret scan, preflight, `scripts/autopilot/`, `docs/autopilot/README.md` and `docs/autopilot/stop-rules.md`) get `needs-owner` instead, and the owner merges those. Everything else, the operating model and CLAUDE.md included, is merged by the bot after an independent review pass.
- No em or en dashes anywhere. Plain words for the owner, with a recommendation for every decision.
- Decisions go in `docs/decisions/`, one numbered file each.
- Label unknowns as Assumption or Not yet known.
- Push back plainly when the owner's idea or decision looks weak: reason with named facts, a better option, then follow his call unless it breaks a safety or ask-first rule. See the shared operating model, section 3.
- How we spar (propose, challenge, decide, park ideas in `docs/vision.md`, write overruled objections into the decision file with `Revisit on:`) and the one daily brief: shared operating model, section 3, "How we spar".
