# Room schema: extensions to the engine format

`docs/engine.md` defines the base room format and is the source of truth. All five rooms in `content/rooms/` use it as is, so they run in the engine today. This file lists the optional extra fields the rooms carry, and proposes further extensions. The engine ignores fields it does not know, so nothing here breaks it. Anything marked **(guess)** is a suggestion for the engine to adopt or drop.

## Base format used (from engine.md)

Room: `id`, `title`, `difficulty`, `skills[]`, `intro`, `outro`, `takeaways[]`, `puzzles[]`. Puzzles unlock in order. Types used: `choice`, `command`, `dragdrop`, `misconfig`.

## Extra fields already present in the rooms

| Where | Field | Meaning |
|---|---|---|
| room | `service` | `entra`, `exchange`, `intune`, `sharepoint`, `defender`. For icons and colour. |
| room | `tagline` | One line for the lobby card (index.json `summary` repeats it). |
| room | `estMinutes` | Same name as index.json. |
| room | `learnLinks[]` | `{title, url}` for the debrief and the Learn section. |
| puzzle | `scene` | Name of the place in the story (for flavour text and future scene art). |
| puzzle | `learning` | `{skill, realWorld, docs}`: the admin skill, why it matters, a Microsoft Learn link. **(guess: links must be verified before launch)** |
| `choice` | `optionFeedback[]` | Same length as `options`. Message to show when that option is picked wrongly, empty string for none. Explains why a tempting wrong answer is wrong. |

Multi-select `choice` puzzles use the engine's array `answer`.

## How design ideas map onto the four engine types

| Idea | Engine type used |
|---|---|
| Put steps in the right order | `dragdrop` with targets "Step 1" to "Step N" |
| Match items to categories, with decoys | `dragdrop`; extra items that fit no target are decoys |
| Fix a settings panel | `misconfig` over a JSON or text file, player flags every bad line |
| Name a table or command | `command` with a regex in `accepts` |

## Proposed extensions (not implemented, all optional) **(guess)**

These come from `docs/research/azureblog-reference.md`, adapted to be our own.

1. **Wrong-fix consequences.** Generalise `optionFeedback` to `dragdrop` and `misconfig`: what a wrong fix breaks ("You blocked the CEO as well").
2. **Evidence gate.** A puzzle field `evidence: { lines: [...], mustPin: [indexes] }`: the player pins the log lines that prove the cause before the fix unlocks, so guessing is not enough.
3. **Clock and hardcore mode.** Room field `clockMinutes`; hints cost time; hardcore mode hides hints.
4. **Phases.** Label puzzles `phase: "find" | "fix" | "prove"` and show them as three locks.
5. **Badges and scoring.** Room field `badge` and a score based on hints used and time.
6. **Branching scenes.** A `scenes[]` list with hotspots, if we later want free exploration instead of strict order.

## Validation

`python3 content/validate.py` checks every room in `content/rooms/` against the engine format and our rules: index entry exists and counts match, answers in range, dragdrop answers cover every target, regexes compile, no em or en dashes.
