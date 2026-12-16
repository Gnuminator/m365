# Answering from the saved Learn pages

Rules for any session (or person) that answers a question with the free search layer. Setup and layers are in `docs/search-layer.md`.

## Steps

1. Build the index from a checkout of m365-baselines (14 s): `python3 -I scripts/search/build.py BASELINES /tmp/index.sqlite`. The build prints the baseline commit; quote it with the answer.
2. Run `ask.py` with at least 5 different phrasings of the question: the question as written, the key nouns only, the setting or error name, the likely exact Learn wording, and a short form. More phrasings cost almost nothing.
3. Read the passages. All six layers are shown on purpose: limits and defaults often sit in a table, a row or a Note box, not in prose.
4. Write the answer from those passages only. Use no memory of what Microsoft "usually" does.
5. Run every quote through `check.py`. A quote that fails is removed or fixed, never kept. Do not shorten a failed quote with an ellipsis: that is rejected on purpose.
6. Give with the answer: the page address, the heading, the page date (`learn_updated_at`), and "preview" when the page says so.

## Hard rules

- "Not covered" only when `ask.py` says `NOT COVERED`. `POSSIBLE` and `INCONCLUSIVE` mean read more or try more phrasings.
- `CANDIDATE` is a lead, not an answer. Read the marked sentence and check that it states the claim. If it does not, search again with other wording.
- A quote must contain the claim itself. A heading, a lead-in line ("... when one of the following is met:"), a list entry that only names a place, a table row about something else, or your own arithmetic is a weak citation: quote the sentence or item that carries the claim, or say the page does not state it.
- If the page you expect is not saved, run `ask.py INDEX --moved URL` (or read the hint in a `check.py` failure) to find the page under its new name. Read it before use.
- A quote is one unbroken piece of one page. Two sentences from two places are two quotes.
- When two pages differ (for example two default values), show both with their dates. Do not pick silently.
- A search that finds nothing in one layer says nothing about the others.
- Never state a number, default or limit that is not in a passage you read in this session.

## Checking quotes

```
python3 -I scripts/search/check.py BASELINES --url https://learn.microsoft.com/intune/... --quote "exact text"
python3 -I scripts/search/check.py BASELINES --file quotes.json     # [{"url": "...", "quote": "..."}]
```

Exit code 0 only when every quote passes. Results: `PASS` with line numbers, or `FAIL` with a reason: page not found, ellipsis, too short, spliced (each sentence exists, but not next to each other), or not found (words changed, added or reordered). Matching ignores markdown marks, quote and dash styles, case and white space, and nothing else.
