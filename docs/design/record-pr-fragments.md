# Record PRs add only new files

Problem: every record PR used to edit the same shared files (the tenant evidence allow list and the `pathScope` list inside a pin file). After one PR merged, every other open PR conflicted or fell behind with a file overlap, and needed an update and a fresh review.

Rule now: a record PR adds new files only. Nothing shared is edited. The checks read the union.

## The two fragment folders

| Need | Add a new file | Format |
| --- | --- | --- |
| Reviewed false positive for the tenant evidence test | `docs/design/tenant-evidence-allow.d/<name>.txt` | one `<path> <rule>` pair per line, `#` comments, same as the old file |
| More paths for an existing source pin | `content/kb-pin-scope/<pin id>/<name>.txt` | one plain repo path or folder per line, `#` comments |

`<name>` must be unique per PR. Use the PR or batch name, for example `pr-b-intune-2026-12-10.txt`. Two PRs that pick the same name would clash, so do not reuse one.

## Who reads the union

- `tests/tenant-evidence.test.mjs` reads the old `tenant-evidence-allow.txt` plus every `.d/*.txt`.
- `content/validate_kb.py` (preflight and CI) adds every fragment to the pin's `pathScope` before it checks that a record path is inside the scope. It also checks the fragments: the folder must be a real pin id, not a live-capture pin, file names plain `.txt`, no empty file, every path plain and relative, no em or en dashes.
- `scripts/kb/check-pins.mjs`, `scripts/kb/pin-diff.mjs` and `scripts/kb/extractors/aadsts.mjs` use the same union (`scripts/kb/pin-scope.mjs`).
- The live check (`scripts/kb/livecheck.py`) reads a record's own pin and path, not `pathScope`, so it needs no change.

## Existing files

`tenant-evidence-allow.txt` and every pin's `pathScope` stay as they are, as the base. They are frozen by convention: new lines go into fragments. Nothing was moved, so the open record PRs that still edit them keep working. When those have merged, the base entries can be folded in if wanted. Not required.

A guard test (`tests/pr-fragments.test.mjs`, data in `tests/frozen-base.json`) fails if the old allow list or the base `pathScope` of a repo pin is edited. Fragment `.txt` files may quote reviewed values in `#` comment lines, but the tenant evidence scan reads their other lines, and any non-`.txt` file in the `.d` folder is scanned in full.

## Trust

A scope fragment widens what a record may cite, exactly like adding a path to `pathScope` did. The merge bot pin rule (claude-workspace decision 0009) only watches the pin folder, so a fragment PR is treated as an ordinary PR and needs the normal independent review. Reviewer: check the added paths exist in the pinned repo at the pinned commit (`node scripts/kb/check-pins.mjs` does this against clones).

## Behind main

The merge bot caller sets `allow-behind-without-overlap: true`, so a green, reviewed PR that is only behind main merges as is when no file changed on main overlaps it. With fragments there is no shared file, so no overlap.
