# Free search layer over the saved Learn pages

Status: in build (Dec 15 2026). Design: `design/free-search-layer-design-2026-12-15.md` in the project files. No AI and no paid API use anywhere in this tool. Standard library Python only.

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

## Grounding check

Every stored passage must be an exact slice of its baseline file at the stored line numbers (line n is line n of the whole file, header included, the same as the pin format). The build fails if that is ever false. Rows are derived text and are not part of this check.

## Known limits (Not yet known unless stated)

- A callout is only the paragraph after the label. A callout with a list or a second paragraph continues as ordinary prose.
- Tab and pivot pages: Not yet known how they look in the markdown, so tabbed content may sit in one passage.
- Index size is about 118 MB for 2,800 pages. Assumption: about 800 MB at 18 to 20 thousand pages. Compression is an option if that matters.
- `> [!NOTE]` syntax does not occur in the baselines. The design note assumed it; Learn's markdown writes the label alone on a line.
