# Free search layer over the saved Learn pages

Status: built (Dec 15 2026), parts 1 to 3. How to answer with it, and the rules: `docs/search-answering.md`. Quote checker: `scripts/search/check.py`. Design: `design/free-search-layer-design-2026-12-15.md` in the project files. No AI and no paid API use anywhere in this tool. Standard library Python only.

## What it is

A SQLite index built from a checkout of [m365-baselines](https://github.com/Gnuminator/m365-baselines). The index is derived, never committed, and rebuilt from scratch every time (about 14 seconds for 2,800 pages on this container; Assumption: roughly 7x that at 18 to 20 thousand pages).

```
python3 -I scripts/search/build.py PATH/TO/m365-baselines /tmp/index.sqlite
```

## What goes in

Each page becomes passages, split by heading and kept as separate layers, because a zero hit in one layer proves nothing about the others:

| kind | what it holds |
|---|---|
| `prose` | paragraphs between other blocks, cut at about 140 words on line boundaries. A long bullet list is cut between lines, and the last line of one passage is repeated as the first line of the next, so a sentence is never separated from the item above it (Dec 16: the old 450-word passages hid a key sentence from the answerer) |
| `callout` | a Note, Important, Warning, Tip or Caution label line plus the paragraph after it |
| `table` | the table, in pieces of 40 rows, header rows repeated in each later piece |
| `row` | one table row written as `Header: cell; Header: cell`, so a default value is found by its name |
| `code` | fenced code, with a tokenizer that keeps `snake_case`, `a.b.c` and `--flag` whole |
| `heading` | headings only, for routing |

Page facts kept per page: Learn address, product (top folder), title, `learn_updated_at`, `read_on`, `sha256`, preview flag (title) and count of "preview" mentions, first paragraph, and the baseline commit the index was built from.

## Asking

```
python3 -I scripts/search/ask.py /tmp/index.sqlite "phrasing one" "phrasing two" ... [--product intune] [--kind prose,row] [--top 3] [--json]
```

Each quoted argument is one phrasing of the same question. All six layers are always searched and shown separately, best passages first, each with its address, heading path, line range, page date, read date and preview flag. Ranking is SQLite FTS5 BM25 with the page title and heading path weighted above the body, and a small boost when the question names a product folder.

The verdict line is enforced by code, not by instructions:

- `CANDIDATE` (called `FOUND` before Dec 16): a passage holds 75 percent or more of the question's content words AND one single sentence or line in it holds at least 50 percent (and at least 2 words). It is a lead, not an answer: it says the words sit close together, not that the sentence answers the question. The closest sentence is printed with its file line. When candidates come from more than one page, the verdict says so, so both pages and dates are shown before answering.
- `POSSIBLE`: no candidate, but a passage holds 50 percent or more of the words spread over several sentences (topic only). Long natural questions carry filler words, so this must be read, never called a gap.
- `INCONCLUSIVE`: nothing close and fewer than 5 phrasings given.
- `NOT COVERED`: nothing close after 5 or more phrasings, across all layers.

Output shows each passage whole (a passage over 400 words, such as a table piece, is cut around the closest sentence and the cut is announced; `--full` prints everything).

Moved pages: Learn renames and moves pages and the saved pages hold no redirect data. `ask.py INDEX --moved URL` and the `check.py` "page not found" message list saved pages with the same last name (or a name that starts the same way). This is a guess to read, not a redirect.

Page staleness (a saved page older than the live one) is a capture matter, not a search matter: the daily Refresh job re-reads pages, and `learn_updated_at` and `read_on` are printed with every hit.

Not built: automatic conflict detection. Two pages that disagree are only flagged by the "several pages" note.

## Grounding check

Every stored passage must be an exact slice of its baseline file at the stored line numbers (line n is line n of the whole file, header included, the same as the pin format). A later table piece must be the table's own two header lines plus the exact slice. The build fails if that is ever false. Rows are derived text and are not part of this check.

## Known limits (Not yet known unless stated)

- A callout is only the paragraph after the label. A callout with a list or a second paragraph continues as ordinary prose.
- Tab and pivot pages: Not yet known how they look in the markdown, so tabbed content may sit in one passage.
- Index size is about 118 MB for 2,800 pages. Assumption: about 800 MB at 18 to 20 thousand pages. Compression is an option if that matters.
- `> [!NOTE]` syntax does not occur in the baselines. The design note assumed it; Learn's markdown writes the label alone on a line.
