# Runbook: audit a batch

Task #394, area #305, epic #285. The order of actions for an auditor, with the exact commands. It links to the pages that own each rule and does not restate them. Where this page and `docs/design/audit-procedure.md` disagree, the procedure wins. Where a schema file in `content/schema/` disagrees, the schema wins.

Status: first version, written 4 December 2026. **Not yet tested.** The test the task asks for is the auditor of the slice-1 audit (task #269) following this page and recording the problems in their pull request. The writer ran the commands in steps 1, 3, 6 and 7 on the current `main` and they run as written. Step 2 (`audit-start.mjs`) is covered by its own tests, and steps 4 and 5 are reading and writing, so nothing could be run there. Labels: **Verified**, **Assumption**, **Not yet known**.

An auditor is a session or person that did not write any record in the batch. Work in a fresh, full clone of `Gnuminator/m365` at the commit of `main` you will audit. Step 1 and step 2 read git history.

## 1. Pick the batch

A batch is the set of records one run or one PR added (`audit-procedure.md` section 4). To see what is waiting, run:

```
node scripts/kb/audit-queue.mjs --list
```

It lists records nobody has audited yet, by service, trust label and age, and records changed since their audit. Take one batch, not a mix. If you cannot name the batch as a PR or a list of ids, stop and write the question in the task.

Write the batch to a text file, one `type/id` per line (for example `knowledge/ca-grant-controls-all-or-one`). Blank lines and lines starting with `#` are ignored. Keep it outside the repo, for example `/tmp/batch.txt`.

## 2. Check you may audit it

```
node scripts/kb/audit-start.mjs @/tmp/batch.txt --session <your session id>
```

Exit 0 means no author of the batch matches your session or your GitHub login. Exit 1 means you helped write something in it: stop, leave the batch for someone else, and say so in the task. Exit 2 means the check could not run (unknown record, no identity): fix that, never skip it. The rule is `audit-procedure.md` section 1 and who counts as an author is in `docs/design/kb-record-format.md`, "Who counts as an author". **Known limit:** agent commits are authored as "Claude", so git alone cannot tell two agent sessions apart. The session id in the record and in the commit trailer is what catches the same session.

## 3. Draw the sample

```
node scripts/kb/sample.mjs /tmp/batch.txt
```

It draws by the plain rule in `audit-procedure.md` section 4 and prints the rule used, the count and the services covered. Copy that rule text into your note. Do not choose records by feel. A high impact record in the sample needs two auditors who do not see each other's judgment (same section).

## 4. Read, in this order

For each sampled record, follow `audit-procedure.md` section 2: the source first, your own notes on what it says, then the record's claim and caveat, then the facts it rests on, then the metadata. If a source cannot be read (404, private, moved), the judgment is `cannot-verify`, with what you tried. For the judgments and what counts as wrong, use sections 3 and 5 there. Do not ask the author what they meant (section 8).

## 5. Write the note

```
cp docs/audits/TEMPLATE.md docs/audits/<batch>-<YYYY-MM-DD>.md
```

Fill in every part of the template: header, one block per record, counts, recommended label changes, not audited, findings. Read the date and times with `date -u`, do not estimate. No source text beyond a short quote with attribution, no credentials, no real tenant names. Mark each finding routine, discovery, contradiction, question or risk (section 6 of the procedure).

## 6. Enter the ledger

Write one JSON file per audit to `content/audits/<batch>-<YYYY-MM-DD>.json`. The shape is `content/schema/audit.schema.json`, and `content/audits/slice1-knowledge-2026-12-03.json` is the example. Then validate:

```
python3 content/validate_kb.py
```

Fix what it says. Besides the shape, it checks that the ledger id equals the file name, that every audited record exists and is audited once, and that the auditor ref is not the same text as an author ref of an audited record. That last check compares text exactly, so it does not replace step 2. Do not change the validator or a schema to get past a failure.

## 7. Report

```
node scripts/kb/accuracy.mjs
npm run preflight
```

Paste the lines for your batch from the accuracy output into the pull request, with the sample size (a rate from fewer than 10 audited records is shown as a count only, `audit-procedure.md` section 7). Open a pull request with the note and the ledger, and post the run report on the task with the counts and the findings.

**Not yet known:** the pass bar. It is set after the first accuracy number (task #446), so do not write "pass" or "fail" for a batch yet. Recommended label changes are recommendations only: an audit never edits a record it audited.

## What this page does not do

It does not decide the sampling rule, the judgments or the label rules, and it does not teach how to read a source. The note template is `docs/audits/TEMPLATE.md`, written by task #443, so this task did not create a second one.
