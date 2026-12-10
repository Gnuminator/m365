# Run report format

Every autopilot worker and reviewer ends with one comment on its task issue. The shape is fixed in `docs/autopilot/README.md`, section "Run report". This page describes it field by field and says how `scripts/board/parse-report.mjs` reads it. It does not change the shape.

## Shape

```
## Run report
session: <link>   task: #N   result: done | partial | blocked | abandoned
started: <UTC time>   ended: <UTC time>   pr: #N   changed lines: N
findings:
- kind: routine | discovery | contradiction | question | risk
  text: one or two sentences
  evidence: link or path
  proposed: what you would do about it
```

No findings: write `findings: none`.

## Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `session` | yes | Link to the session that wrote the report. |
| `task` | yes | Task issue number, `#N`. |
| `result` | yes | One of `done`, `partial`, `blocked`, `abandoned`. |
| `started`, `ended` | no | UTC times as written. Real reports use `19:40Z`, `2026-12-03T19:36Z` and `2026-12-03 19:40Z`, so the parser keeps them as text. |
| `minutes` | no | Older reports gave `minutes: N` instead of start and end. Read as a number. |
| `pr` | no | Pull request number, or empty or `none`. |
| `changed lines` | no | A number. Older reports wrote `about 90`: the parser gives `changedLines: null` and keeps the words in `changedLinesRaw`. |
| `findings` | yes | `none`, or a list. |

Header fields sit on a line each, separated by three spaces.

## Findings

Each finding starts with `- kind:`. The kind is exactly one of the five in `docs/autopilot/planner.md` step 8: `routine`, `discovery`, `contradiction`, `question`, `risk`. `text` is required. `evidence` and `proposed` are optional (some real reports leave `proposed` out). A value may continue on the next indented line.

## Parser

`node scripts/board/parse-report.mjs comment.txt` (or text on stdin) prints JSON. A malformed report prints one line starting `malformed run report:` with the cause and exits 1. In code, `parseReport(text)` throws `ReportError`, and `tryParseReport(text)` returns `{ ok, report }` or `{ ok: false, error }`.

Assumption: the comment text is the report only, plus the usual `---` footer. Text before the `## Run report` heading is rejected.

Not yet known: how many reports in the wild deviate from this shape beyond the five fixtures in `tests/fixtures/board/reports.json`.
