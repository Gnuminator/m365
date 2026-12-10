# Runbook: add a source

Task #392, area #305, epic #285. How a source goes from "we want it" to "it is pinned, licensed and snapshotted". It links to the pages that own each rule and does not restate them. Where this page and a schema file in `content/schema/` disagree, the schema wins.

Status: first version, written 3 December 2026. **Not yet tested.** The test the task asks for is a session that did not write this page adding one small public repo by following it and recording the problems in its pull request. Until that has happened, treat every step as a draft. Labels: **Verified**, **Assumption**, **Not yet known**.

## Two different lists

Do not mix these up. A new source may need one or both.

| List | What it is | Where | Owner of the rules |
| --- | --- | --- | --- |
| Source pin | A public repo read at one exact commit, with its licence and credit text. Knowledge records cite pins | `content/kb/pins/<id>.json` | `docs/design/kb-record-format.md` section 4, `content/schema/source-pin.schema.json` |
| Registry entry | A feed, page or API we watch for changes, with its lane, tier and quiet-time limits | `content/registry/sources.json` | `content/schema/source-registry.schema.json`, `docs/design/change-tracking.md` section 7.1 |

A docs repo we want to read facts from needs a pin (and a snapshot). A blog feed we want to watch needs a registry entry only. A repo that we both read and watch for new commits needs both.

## Part A: add a repo (pin and snapshot)

Work on one commit. Write its full 40 character id in everything.

1. **Decide the repo is worth it.** Is it Microsoft only (scope rule), public, and under an active area or epic? If it is not, stop and write the question in the task. **Assumption**: no other gate is needed for a small public repo.
2. **Read the licence.** Follow `docs/runbooks/licence-check.md` at that commit, including its decision rules. Outcomes are pin, do not pin, or ask the owner. Do not go on if it says do not pin. Credit wording comes from `docs/design/attribution.md` (status Proposed, so the owner decides before anything is public).
3. **Check the source is still reachable.** Many Microsoft docs repos are being retired (`docs/research/retiring-docs-angle.md`, `docs/research/learn-public-coverage.md`). If the repo is gone from Microsoft's account, say where you read it from (a fork) and why you think the fork is unmodified, as `docs/research/learn-snapshot-manifest.md` does for the two fork rows.
4. **Snapshot first.** Copy the text files (markdown, yml, yaml and the licence files, no images, nothing changed) into the private snapshot repo `Gnuminator/m365-docs` under `sources/<repo>/`. Add one row to its `MANIFEST.md`: repo, commit, commit date, file count, licence read, code licence. Keep the copy private until a launch decision (the manifest says so). Do not commit the snapshot to this repo.
5. **Write the pin.** One JSON file in `content/kb/pins/`, id `<short-repo-name>-<first 8 characters of the commit>` (the existing pins show the pattern). Fields come from the schema. `licenceCheck` is `read` only if you did step 2 at this commit. `storage` is a label such as "private snapshot repo, sources/<repo>". `pathScope` lists only the folders you will cite.
6. **Validate.** Run `python3 content/validate_kb.py`. Fix what it says. Do not add the pin to an allow list to get past it.
7. **Choose the extractor.** The contract is `docs/design/extractor-contract.md`. **Not yet known**: whether a runner and a first real extractor exist (area #110). If none fits, do not write one in this task. Open a task under #110 and say which files the source needs read.
8. **Open the PR.** Put the licence check note (template in `licence-check.md`) in the PR body. List the files you changed. Say what you did not check.

## Part B: add a feed, page or API to watch (registry entry)

1. **Find the address and load it once.** Use `node scripts/feeds/probe.mjs --url <address>` (task #453). It prints status, kind, item count and newest date. A failing probe from the sandbox does not prove the feed is broken, since many hosts are blocked here. Say which it was.
2. **Read the terms for automated use.** The registry field `termsNote` is never empty. If you could not read the terms, write `Not yet known`.
3. **Pick lane, tier and method.** Lane `signal` for the fast lane (leads), `confirmation` for official pages. Tier 1 official docs and release notes, 2 official blog or support, 3 community (`docs/design/content-model.md`).
4. **Set the gaps.** `normalGapDays` is the longest quiet spell that is normal, `alarmGapDays` must be larger. Measure from the feed dates if it loads, as section 7.1 of `change-tracking.md` did. Otherwise write the number as an Assumption in `notes`.
5. **Add the entry.** Edit `content/registry/sources.json` (one entry per source, unique `id`, the fields in the schema). Run `python3 content/validate_kb.py`, which checks the registry shape, unique ids and gap order.
6. **Open the PR.** One source per PR. Put the probe output in the body, with the date.

## What can go wrong

| Problem | What to do |
| --- | --- |
| The licence is unclear or the files disagree | Follow the decision table in `licence-check.md`. When unsure, do not pin, ask the owner |
| The repo is gone | Pin only if a fork is a faithful copy and you can say why. Otherwise treat it as not available |
| The probe fails from the sandbox | Report it as unreachable from here, not as dead. Keep the entry only if the address is known to be right |
| The validator rejects the record | Fix the record. Never weaken a schema to pass |
| The snapshot is large | Text only. Over a few hundred MB, ask first (see issue #420 on repo size, **Not yet known**) |
| The source asks for sign in, a key or a payment | Stop. That is an ask-first item (accounts, money) |

## Who reviews

A different session than the author, as for every PR (`docs/operating-model.md`). The reviewer re-reads the licence files at the pinned commit, not the author's note.
