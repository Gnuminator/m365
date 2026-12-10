# 0005: Knowledge base record format

Status: DECIDED autonomously on 2026-12-03 (tell-after tier). The owner can say "undo".

## Decision
The knowledge base is made of four kinds of record, each one JSON file named after its id, checked by JSON Schema files in `content/schema/` and a validator in `content/validate_kb.py` that runs in preflight: source pin, fact, knowledge, change event. Details in `docs/design/kb-record-format.md`.

In plain words: every fact we hold says exactly which repo, at which commit, it came from, how to credit it and what we changed. Facts pulled by script carry no opinion. Judgments are written separately, in our words, and always show how far they can be trusted. A change found in a feed or a diff is kept as its own record and stays a "lead" until an official source confirms it.

Tier: tell after, because it adds a folder layout and a validation approach, both reversible in a PR revert (operating model section 3).

## Choices inside the decision

| Choice | Chosen | Alternatives | Reason |
| --- | --- | --- | --- |
| File format | JSON, one record per file | YAML, one big file per type | Matches the room files and `content/validate.py`. No packages needed. Easy to diff. One file per record avoids merge collisions when several agents write at once |
| Schema language | JSON Schema files, checked by a small standard library validator | A Python only validator with the rules in code; a schema package such as jsonschema | The schema files can be read by any tool later. No new dependency, which keeps preflight install free. The validator refuses keywords it does not support, so schemas cannot pass by accident |
| Credit text | Once per source pin, referenced by every record | Copy the credit into every record | One place to fix, cannot drift. Each record still carries the link and a change note, so a single record is not credit free |
| Samples | Under `content/kb/samples/`, flagged `sample: true`, placeholder commits, real records may not use them | Real looking records with guessed commits | This session could not read the MicrosoftDocs repos, so a real commit or path would be invented. Flagged samples prove the shapes without pretending to be knowledge |
| Change Event | Add `schema`, `type`, `attribution`, `pin`; make `source` a slug and `confirmedBy` a source reference | Keep the proposal exactly | The proposal had no version field and no credit, which the licence needs. Listed in section 10 of the design doc |

## What this does not decide
- Real commit ids, real file paths, licence file reads, the private mirror location. Not yet known, needs spike S10.
- Guide and Checklist schemas (#32) and the web page source registry (#21). Linked, not duplicated.
- Whether one file per record survives tens of thousands of facts. Assumption: yes for the first slice. Revisit after the first bulk run.

## Reason
Issue #58. Every later piece (the extraction scripts, the change collectors, the products) needs a fixed shape to write to and a check that catches a record with no source or no credit before it merges.

## Versioning (added for task #345)

Decision (autonomous, tell-after): the version of a record's shape is the number in its `schema` field (`knowledge/1`), not a second field. In plain words: we already have a required version on every record, so adding `schemaVersion` would only create two numbers that can disagree.

- Reason: `schema` is already required on all record types, already holds `<type>/<integer>` and is already pinned by a `const` in each schema file. The task asked to prefer reusing it if it carries the version, and it does.
- Rule: the number is a whole number starting at 1. A change that breaks old records raises the number in the schema file and adds a migration task. Adding an optional field does not.
- Checked by `content/tests/test_validate_kb.py`: every record schema requires `schema` and pins it to `<type>/<integer>`, a record without it fails, a record with an unknown or malformed version fails, and every record in `content/kb/` carries its version.
- Overruled option: a separate integer `schemaVersion`. Revisit on: the first time a shape change must keep two versions side by side. Then the `const` becomes an `enum` of supported versions.
