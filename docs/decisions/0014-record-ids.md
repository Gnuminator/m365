# 0014: Record ids, renames and tombstones

Status: DECIDED autonomously on 2026-12-03 (tell-after tier), as task #337 under epic #280. The owner can say "undo". It writes down what the validator and the 103 existing records already do, and adds the rename and delete rules.

## Why

Ids are used in `basedOn`, `affects`, `related`, `supersededBy` and later in tutor answers and links. If an id changes, those links break without a sound. We fix the grammar once and say what happens when a thing is renamed or removed.

## What exists today (Known, read from `content/schema/common.schema.json` and `content/kb/`)

- The id grammar in the schema is `^[a-z0-9]+(-[a-z0-9]+)*$` with a maximum of 80 characters: lower case letters and digits, parts joined by hyphens.
- The id is the file name without `.json`, and the validator checks they match.
- Counted on 3 Dec 2026: 103 records under `content/kb/` (93 facts, 7 knowledge, 3 pins; not counting `samples/`). All 103 match the grammar. The longest id is exactly 80 characters, so there is no room left under the cap for that family of facts.
- Long fact ids end in an 8 character hex suffix (for example `...-c97ccfe7`). Assumption: the suffix is a short hash the Graph extractor adds to keep two long names apart after cutting them to fit. Not checked against the extractor code, which is not on main.
- A reference is written `type/id`, with the type from the fixed list in `kb-record-format.md` section 2.
- Facts have `status: superseded` and a `supersededBy` field. Knowledge records have `status: retired` and `retiredBecause`, but no `supersededBy`.

## Options

| Option | What it means | For | Against |
| --- | --- | --- | --- |
| A. Keep hyphens | The grammar stays as the schema has it | Zero migration. All 103 records already pass. File names stay simple | The task text suggested dots; this ignores that |
| B. Dots between parts, as in `graph.get.devices` | Dots separate the parts | Reads as a path | Every id and file name and every reference changes, the schema pattern and a mapping both change, and nothing gets safer |
| C. Opaque ids such as `k-00041` | A counter, no words | A rename never changes the id | Nobody can read a link, and a counter needs a place that hands out numbers |

## Recommendation: A, keep hyphens

Dots add a migration of 103 files and every reference for no gain in safety (the owner asked to be told when an idea is weak, and the dot idea is a style choice, not a need). Opaque ids solve renames but make every review and log harder to read. Hyphens keep what works.

## Rules (decided)

1. **Grammar.** Lower case letters and digits in parts joined by single hyphens, at most 80 characters, no leading, trailing or doubled hyphen. This is the schema as it stands. A longer name is cut and ends in `-` plus 8 hex characters of a hash of the full name, so two cut names cannot collide.
2. **An id is permanent.** Once a record with an id is on main, that id is never used for anything else, even after the record is removed (this repeats `kb-record-format.md` section 2).
3. **Never rename in place.** A rename is a new record with the new id. The old file stays, with these fields:
   - Fact: `status: superseded` and `supersededBy: fact/<new id>`. This already exists.
   - Knowledge: `status: retired` and `retiredBecause` naming the new id in plain words. Assumption: a `supersededBy` field on Knowledge is better, since a person cannot follow a sentence. That is a schema change for epic #280 (a migration task under it), not made here.
   - Source pin and Change Event: pins are never renamed, a new commit is a new pin. A change event is never renamed, a wrong one is set to `rejected`.
4. **Old ids keep resolving.** Because the old file stays, `basedOn`, `related` and `affects` that point at the old id still resolve. A tool that shows a superseded or retired record follows `supersededBy` and shows the new one first.
5. **Deleting.** A record is removed by setting it `superseded` or `retired`, never by deleting the file. That retired file is the tombstone: its id stays taken and links stay valid. The one exception is a record that must come off the repo for a legal or safety reason (see the takedown task under epic #286). Then the file is replaced by a tombstone with only the required fields and the reason `removed`, and the removal is written in a decision file. Not yet known: whether the schema allows a tombstone that thin. A schema task under #280 decides.
6. **Check.** The validator already checks grammar, length, file name and that references resolve. It does not yet check that an id is never reused after a removal, because git history is needed for that. Not yet known: whether to check it in preflight against `origin/main` (a task for epic #280).

## To be migrated

Nothing. Every existing record id satisfies the grammar (Known, checked by listing all 103 file names against the pattern on 3 Dec 2026). The longest ids are at the 80 character cap, so any new name in that family needs the cut and hash rule above.

## Objection

The task text described the grammar as parts joined by dots. This decision keeps hyphens, because that is what 103 records and the schema use. The owner can overrule and pick B: it costs a migration task for all records and references.

Revisit on: when the first schema migration under epic #280 is written, or when a record has to be renamed for real, whichever comes first.
