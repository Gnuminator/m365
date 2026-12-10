# Runbook: read a licence before a pin is created

Task #415, area #108, epic #104. Status: first version, written 2026-12-03. Part of the "Read and record the licence for every new pin" area.

Why this exists: a source pin (see `content/schema/source-pin.schema.json`) needs a licence we have read, not one we assume. Wrong licence handling is a legal risk to the owner as publisher, and we are not lawyers (Assumption: nothing here is legal advice). When the steps below do not give a clear answer, do not pin. Park the repo with a note and a question for the owner.

## When to use it

Every time someone wants to add a new source pin, or move an existing pin to a new commit where the licence files changed. One check per pin, done before any record cites the pin.

## Steps

Work on the exact commit you will pin, never on "main" in general. Use the full 40 character commit id in every link you write down.

1. **List the licence files at that commit.** Look at the repo root and the folders in `pathScope`. Names to look for: `LICENSE`, `LICENSE.md`, `LICENSE.txt`, `LICENSE-CODE`, `LICENSE-DOCS`, `COPYING`, `NOTICE`, and a `licenses/` folder. Write down every one you find, with its path.
2. **Read each file, do not trust the name.** A file called `LICENSE` can hold a different licence than the README claims. Write down which licence text it actually is (for example "plain MIT text", "Creative Commons Attribution 4.0 text", "Creative Commons Attribution NonCommercial NoDerivs 3.0 text"), who holds the copyright, and which material it says it covers (code, documentation, or both).
3. **Read the README licence section, if any.** Write down exactly what it claims, and for which material (docs, code, both). Note when there is no licence statement at all.
4. **Check scope.** Does each licence cover the folders in `pathScope`? A docs licence does not always cover code samples, and a code licence does not always cover prose.
5. **Compare.** Fill in the comparison table in the note (template below). Then decide using the rules in "Decision rules".
6. **Write the credit text.** Store it once on the pin: who to credit, the source URL, and a change notice that says we reworded or extracted the material. Keep it in plain words, and add "Not endorsed by Microsoft" for Microsoft repos.
7. **Set the pin fields.** `licenceCheck` is `read` only when you read the files in steps 1 and 2 at this commit. Otherwise it is `assumption`. `licence` is the schema value that fits, or `other` when the files disagree or are unusual (explain in `notes`).
8. **Keep the note.** The note goes in the pin's `notes` field in short form. The long form goes in the pull request that adds the pin.

## Decision rules

| Situation | What to do |
| --- | --- |
| One licence file, clear text, matches the README, covers the scope | Pin it. `licenceCheck: read`. |
| The licence allows copying and changing with credit (for example CC-BY-4.0 or MIT) | Pin it, store the credit and the change notice. |
| Two licence files that disagree, and both allow copying and changing with credit | Pin it. Use `licence: other`. Record both texts in `notes`. Use the strictest credit wording that satisfies both, and always include the change notice. Mark the disagreement as Not yet known (not resolved). |
| A licence file exists and allows copying and changing with credit, but the README claims a different licence that also allows it (the Entra case) | Pin it. Use `licence: other`. Record the file text and the README claim in `notes`. Use the strictest credit wording that satisfies both, and always include the change notice. Mark the mismatch as Not yet known (not resolved). This row applies to Entra, see worked example 1. |
| Two licence files that disagree, and one of them forbids derived works (NoDerivs) or commercial use (NonCommercial) | Do not pin. Park it. Our records reword the text, which a NoDerivs term could forbid. Ask the owner. See worked example 2. |
| No licence file | Do not pin. Public on GitHub does not mean free to copy (Assumption: the default is all rights reserved). |
| README claims a licence, and no licence file at all grants what the README claims or anything comparable (for example the only file forbids copying, or there is no file that allows copying with credit) | Treat as `assumption`. Do not pin docs text. Facts such as a path or a name may still be taken from a data file under a different clear licence. |
| The licence file is not readable at that commit (missing, binary, or the repo went private) | Do not pin. Record it as a source status problem for the weekly check. |
| Anything else, or you are unsure | Do not pin. Write the question down for the owner. |

A pin never becomes "safe" by being popular. Reading is the check.

## Which parts a pin may cover

Facts from data files (paths, enums, permission names) and rewritten statements are different cases. This runbook only decides whether a repo may be pinned and how to credit it. It does not decide how much text may be copied. Quote only short passages, with attribution, whatever the licence allows.

## Note template

Copy this into the pull request that adds the pin. Replace every field. Leave "Not yet known" where it applies.

```
Licence check for <owner/name>
Commit: <40 character id>
Checked on: <date> by <session or person>
pathScope: <folders>

Licence files found (path, what the text really is, copyright holder, what it says it covers):
- <path>: <text>, <holder>, <covers>

README licence statement (quote or "none"):
- <text and what it covers>

Does each licence cover the pathScope? <yes / no / partly, which part>

Do the files and the README agree? <yes / no, how they differ>

Decision (from the rules table): <pin / do not pin / ask the owner>
Credit text to store: <one or two sentences>
Change notice to store: <one sentence>
licence field: <value>   licenceCheck: <read / assumption>
Not yet known: <list, or "none">
```

## Worked example 1: Entra docs (permissive file, README claims a different permissive licence)

Source: pin `content/kb/pins/entra-docs-670712f0.json` and `docs/research/learn-public-coverage.md`, read on 2026-12-03 at commit `670712f015d2cca4e3dc40cbd2cfc3c3fdc09c65`.

| What | Finding |
| --- | --- |
| `LICENSE` | Plain MIT text. No CC-BY text in it. |
| `LICENSE-CODE` | MIT, copyright Microsoft Corporation, covers code samples. |
| README | Says documentation is CC-BY-4.0 and code is MIT. |
| Agree? | No. The README says docs are CC-BY-4.0, the root `LICENSE` file is MIT. |

Decision by the rules: the row "A licence file exists and allows copying and changing with credit, but the README claims a different licence that also allows it" applies, not the "README claims a licence but no licence file" row, because the root `LICENSE` file is permissive MIT. Both the file and the README claim allow copying and changing with credit, so the repo may be pinned. The pin uses `licence: other`, `licenceCheck: read`, and credit text that names the README claim (CC-BY-4.0 for docs, MIT for code) and says "Not endorsed by Microsoft". The change notice says statements were extracted and reworded. The disagreement itself stays Not yet known (unresolved), and the pin says so in `notes`. The working rule is to give credit and a change notice either way.

## Worked example 2: Graph docs (two files that disagree, one forbids derived works)

Source: `docs/decisions/0007-graph-sources-without-docs-repo.md`, read on 2026-12-03 at commit `fd931766` of `microsoftgraph/microsoft-graph-docs-contrib` (short id as recorded in the decision).

| What | Finding |
| --- | --- |
| `LICENSE` | Creative Commons Attribution 4.0 text. |
| `LICENSE.md` | Says Creative Commons Attribution-NonCommercial-NoDerivs 3.0 United States for "Microsoft Office Documentation", and reserves all other rights. |
| README | No licence statement. |
| Agree? | No, and one of the two forbids derived works. |

Decision by the rules: do not pin the docs repo. Our records reword the text, and a NoDerivs term could forbid that. Facts like a path or a permission name are probably not protected, but that is an Assumption, so the project took them from two plain MIT data repos instead (`msgraph-metadata` and `microsoft-graph-devx-content`) and left the docs repo alone until a person resolves the licence. The cost is stated in decision 0007: no page text from that repo.

## Related

- Pin schema: `content/schema/source-pin.schema.json`
- Decision record: `docs/decisions/0005-kb-record-format.md`
- Retirement and snapshot context: `docs/research/learn-snapshot-manifest.md`
