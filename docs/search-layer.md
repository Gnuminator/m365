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
| `prose` | paragraphs between other blocks, cut at 450 words on paragraph boundaries |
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

- `FOUND`: at least one passage holds 75 percent or more of the question's content words (and at least 2 words). When strong passages come from more than one page, the verdict says so, so both pages and dates are shown before answering.
- `POSSIBLE`: nothing strong, but a passage holds 50 percent or more. Long natural questions carry filler words, so this must be read, never called a gap.
- `INCONCLUSIVE`: nothing close and fewer than 5 phrasings given.
- `NOT COVERED`: nothing close after 5 or more phrasings, across all layers.

Not built: automatic conflict detection. Two pages that disagree are only flagged by the "several pages" note.

## Grounding check

Every stored passage must be an exact slice of its baseline file at the stored line numbers (line n is line n of the whole file, header included, the same as the pin format). A later table piece must be the table's own two header lines plus the exact slice. The build fails if that is ever false. Rows are derived text and are not part of this check.

## Known limits (Not yet known unless stated)

- A callout is only the paragraph after the label. A callout with a list or a second paragraph continues as ordinary prose.
- Tab and pivot pages: Not yet known how they look in the markdown, so tabbed content may sit in one passage.
- Index size is about 118 MB for 2,800 pages. Assumption: about 800 MB at 18 to 20 thousand pages. Compression is an option if that matters.
- `> [!NOTE]` syntax does not occur in the baselines. The design note assumed it; Learn's markdown writes the label alone on a line.
