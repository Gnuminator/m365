# Engine and room format (prototype)

The site is plain static HTML, CSS and ES modules. There is no build step and no dependencies, so
GitHub Pages can serve the repository root as is. Run it locally with `python3 -m http.server`
and open http://localhost:8000.

## Layout

- `index.html`: site shell with Play, Learn and Tools nav, hash routing (`#/play`, `#/play/<room>`).
- `js/engine.js`: room runner (intro, steps, hints, checking, win screen).
- `js/puzzles/`: one renderer per puzzle type, registered in `js/puzzles/index.js`.
- `js/progress.js`: progress in `localStorage` (`m365.progress.v1`).
- `content/rooms/index.json`: room list. `content/rooms/<id>.json`: one file per room.

## Room JSON

Top level: `id`, `title`, `difficulty`, `skills[]`, `intro`, `outro`, `takeaways[]`, `puzzles[]`.
Puzzles unlock in order. Each puzzle has `id`, `type`, `title`, `story`, `prompt`, `reward`
(the item the player collects), `hints[]` (revealed one at a time), `explanation`, plus:

| type | fields |
| --- | --- |
| `choice` | `options[]`, `answer` (index, or array of indexes for multi-select) |
| `command` | `shell`, `promptPrefix`, `accepts[]` (regex strings, case-insensitive unless `caseSensitive`) |
| `dragdrop` | `items[{id,label}]`, `targets[{id,label}]`, `answer{targetId: itemId}` |
| `misconfig` | `filename`, `lines[]`, `issues[]` (1-based line numbers the player must flag) |

All text is rendered with `textContent`, so room files cannot inject HTML.
Add a puzzle type by writing a renderer that returns `{ el, check() }` and registering it.

## Schema alignment

This is the engine's own minimal schema. If the room design thread's `docs/design/room-schema.md`
lands with different field names, add a small adapter in `js/engine.js` (`validateRoom`) or
rename fields in the content files.
