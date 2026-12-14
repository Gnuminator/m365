# 0029: Hold back records on old frozen pages from the export

Status: DECIDED on 2026-12-14 (the owner, card "Hide, then rewrite by priority"; method chosen by the coordinator on his behalf, see Reason)
Tier: tell-after

## Decision
The export bundle leaves out every knowledge record that cites no `m365-baselines` pin, and every retired record.

In plain words: records that rest on old frozen copies of Microsoft's docs are not passed on as current. The files stay, nothing is deleted, and a record returns by itself when a rewrite cites a fresh page.

## Options considered

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Export rule on the pin | Yes | Mark 1,293 records `retired` | Wrong meaning, needs 1,293 hand edits (scripted edits are not allowed), each rewrite would have to undo it |
| Export rule on the pin | Yes | New `held` status | Needs a schema change (hand merge) plus the same 1,293 edits |
| Export rule on the pin | Yes | Move files to a held folder | Breaks `knowledge/<id>` references from audits |

## Reason
Every record is `draft` today and the export ignored status, so the site, search, MCP and backup would all have shown old records as current. The owner's rule is that no outdated information goes into the knowledge base except as labelled history. A rule in `scripts/build/export.mjs` fixes that with one small change. The bundle manifest reports `counts.heldBack`, so the number is visible. As of main 634736c about 1,293 of 4,018 records are held back (Assumption: the count moves as rewrites merge).

## What this does not decide
- It does not hide the raw JSON files in the public repo. Anyone reading `content/kb/knowledge/` directly still sees them. Hiding those needs a different step (a visible flag in each file or a move), not decided.
- Records with older `live-plain` pins also count as held back until they cite a baselines pin. Assumption: that is what the owner wants, because those pins are older live captures, not fresh baselines.
- The order of rewrites (the priority list is in the project files, `design/hide-and-rewrite/`).

## Revisit on:
When fewer than 100 records are held back, or when a site that reads the bundle ships.
