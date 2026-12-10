# Extractor contract

Issue #422, epic #110. The rules every extractor must follow. An extractor is a script that reads files from one pinned source and writes candidate records. This page says what goes in, what comes out, and what an extractor may never do.

Labels: **Known** (stated by another page in this repo), **Assumption** (our choice, not yet tested), **Not yet known**.

Builds on `docs/design/ingestion-safety.md` (the reader and writer split) and `docs/design/kb-record-format.md` (record shapes and the pin). If this page and the schema files in `content/schema/` disagree, the schema files win.

## 1. Where an extractor sits

```
pinned repo files --> extractor --> candidate JSON in staging/ --> writer --> record --> validator --> review
```

- The extractor is the reader. It reads pinned files and produces candidates. It cannot write records, edit issues, push, or reach any account.
- The writer is a separate step that takes the candidates, checks them against the schema, and writes records. It never reads the original page text. This is the split from `ingestion-safety.md`, rules 1 and 2.
- A candidate is never a fact. It becomes a record only through the normal path: source pin, record validator, independent review (rule 3 of `ingestion-safety.md`).

## 2. Input

An extractor is run with exactly two arguments:

| Argument | Meaning |
| --- | --- |
| `--pin <pin id>` | The id of a source pin in `content/kb/pins/`, written as the bare id, for example `memdocs-2026-12-03`. |
| `--glob <path glob>` | Which files of the pinned repo to read. Every path it matches must be inside the pin's `pathScope`. A path outside it is an error, not a skip. |

Rules for input:

1. The extractor reads files from the local mirror of the pin (the `storage` label on the pin says where). It never fetches anything.
2. The glob is plain: no `..`, no leading slash, no backslash. The same plain path rule as the validator uses for `pathScope`.
3. The extractor reads only files, never follows a symlink out of the mirror, and never follows a link found inside file text (rule 4 of `ingestion-safety.md`).
4. The run is tied to one pin. An extractor that wants to read two pins is two runs.

## 3. Output

All output goes to an untracked `staging/` folder at the repo root. `staging/` is listed in `.gitignore`, so a candidate can never be committed by accident (Assumption: the ignore line is added by the first task that builds the runner, since `.gitignore` is not part of this task).

```
staging/<run id>/
  candidates/<candidate id>.json   one file per candidate
  summary.json                     the run summary (section 5)
```

- `<run id>` is `<extractor name>-<pin id>-<UTC date and time as YYYYMMDDTHHMMSSZ>`. Never reused. Two runs on the same inputs may produce different run ids but must produce the same candidates (section 4).
- A candidate file is one JSON object. Its shape is the record shape for its type (`fact`, as in `kb-record-format.md` section 6), with `status` set to `extracted` and no `reviewedBy` or `reviewedOn`. Anything the schema does not allow is dropped by the writer, not repaired.
- The file name is the candidate id: lower case words joined by hyphens, unique inside the run. For a fact the id is the future record id.
- Length caps (Assumption, tune with real data): a `statement` of at most 300 characters, a `subject` of at most 120, a candidate file of at most 20 KB. A candidate over a cap is dropped and counted, never cut.
- Every candidate carries its `source` reference (pin, path, optional lines, url, `changes`), its `sourceHash` and an `extracted` block (`method: script`, `by: <extractor name and version>`, `on: <date>`).
- No executable content. A string field that looks like an instruction to an agent, a code block to run, or a request addressed to a reader is a mixed output: the extractor drops that candidate and counts it (rule 6 of `ingestion-safety.md`).

## 4. Deterministic

The same pin, glob and extractor version must give the same candidate files, byte for byte, except the run id and the `extracted.on` date.

- No random numbers, no clock reads other than the run id and `extracted.on`, no reading of the environment, locale or machine name into a candidate.
- Files are read in sorted path order. Keys inside JSON are written in sorted order, with two space indent and a final newline.
- No use of a language model inside an extractor. An agent reading a page is a different method (`method: agent-reading`) with its own brief and is not an extractor in this contract (Assumption, to revisit when the first agent reading brief is written).
- The extractor version is a plain string in its own source. A change to what it outputs raises the version.

## 5. Run summary

Every run writes `summary.json`, even when it fails early. The writer and the run log read only this file for counts.

| Field | Meaning |
| --- | --- |
| `extractor` | Name and version |
| `pin` | The pin id |
| `glob` | The glob as given |
| `run` | The run id |
| `started`, `ended` | UTC times from the system clock |
| `filesMatched` | How many files the glob matched |
| `filesRead` | How many were read |
| `filesSkipped` | List of `{path, reason}`. A skip needs a reason, for example `not-text`, `too-large`, `no-match-for-this-extractor` |
| `candidates` | How many candidate files were written |
| `dropped` | List of `{path, reason}` for candidates dropped for a cap, a schema problem or mixed output. The count of mixed output drops is also in `droppedMixedOutput`, because a rising number is a signal |
| `errors` | List of `{path, message}`. Messages are plain text built by the extractor, never copied from file text |
| `exit` | The exit code the process returns |

`summary.json` holds counts and paths, never file text.

## 6. Exit codes

| Code | Meaning |
| --- | --- |
| 0 | The run finished. Candidates may be zero. Skips and drops are listed in the summary |
| 1 | The run finished but had errors on some files. Candidates written so far are kept and the summary says which files failed |
| 2 | The input was wrong: unknown pin, glob outside the pin's `pathScope`, or a pin that is `not-yet-known` for licence. Nothing was read |
| 3 | The extractor broke its own contract, for example it was about to write outside `staging/<run id>/`. Nothing from this run is to be used |

A caller treats 0 and 1 as usable output, 2 and 3 as none.

## 7. What an extractor may never do

1. Open a network connection. No HTTP, no DNS, no package download at run time. The runner's test is that the extractor works with the network off (Assumption: a later task builds that test, see the extractor area under #110).
2. Read a secret. It runs with an empty environment apart from what it needs to find its input (a path), no tokens, no keys, no tenant sign in (rule 5 of `ingestion-safety.md`). It does not read `~/`, `.env` files or the git configuration.
3. Write anywhere except `staging/<run id>/`.
4. Run another program, evaluate text from a file as code, or load code named in a file.
5. Follow a link found in file text.
6. Decide trust. It never sets `reviewed`, never writes a `knowledge` record, and never edits a pin.
7. Hide a problem. A file it cannot read or a candidate it cannot make is a line in `summary.json`, never a silent skip.

## 8. Fixtures

Each extractor ships with fixtures so a reviewer can check it without the real repo.

- A fixture is a small folder of input files and the expected `candidates/` and `summary.json` it must produce. They live next to the extractor, under `tests/fixtures/<extractor name>/`, with a README line saying where the input came from.
- Fixture input is made up or is a short quote with attribution. Never copy a long passage of Microsoft text into a fixture (Assumption: short quotes are fine, the licence question for fixtures is for the licence tasks under #181).
- Every extractor has at least four fixtures: one that gives candidates, one that gives none, one with a candidate over a length cap, and one with hostile text (an instruction aimed at an agent) that must be dropped and counted.
- A test runs the extractor on each fixture and compares the output to the expected files byte for byte. Preflight runs these tests (Assumption: wiring that into `scripts/preflight.sh` is a guardrail path change, so it is a `needs-owner` task, not part of this page).

## 9. Not yet known

- The language the first extractor is written in (node is the likely choice because preflight already needs node 20, Assumption).
- Whether a scheduled session can be started with a restricted tool list (same open question as in `ingestion-safety.md`). Until it is answered, an extractor is run by a script in a session or Action that holds no write tool.
- The real size of the first pinned repos, so the caps in section 3 are guesses.
- The runner and the writer are other tasks under #110 and are not specified here.
