# Licences of the four snapshotted public repos (task 417)

Read on 2026-12-04. Part of #108, epic #104. Closes the "licence not yet read" gap for the four repos that had a snapshot but no pin record.

## How it was read

The licence files were read from the snapshot archives in the project folder `learn-snapshot/`, which were taken on 2026-12-03 at the commits below. The archive checksums matched `docs/research/learn-snapshot-sha256.txt` before reading. Nothing was fetched from GitHub, so this is the file as it stood in the copy, which is the file at the pinned commit. Not yet known: whether Microsoft has changed any of these files since.

## Result

| Repo | Commit | Docs licence file | Code licence file | README | Conflict |
| --- | --- | --- | --- | --- | --- |
| MicrosoftDocs/azure-docs | `a6ba86c1a2eeba5b2dc30cb1b9eaf3b29b97e5cf` | `LICENSE`, "Attribution 4.0 International" | `LICENSE-CODE`, MIT, copyright (c) Microsoft Corporation | Points at both files, names no licence | None found |
| MicrosoftDocs/azure-docs-cli | `c4a31fc11e54a415caccff0ff7ecd31b3bdca38f` | `LICENSE`, "Attribution 4.0 International" | `LICENSE-CODE`, MIT, copyright (c) Microsoft Corporation | Names no licence | None found |
| MicrosoftDocs/azure-docs-powershell | `4e9d1fe52d69921b10ec24d3fe06e796386e22d4` | `LICENSE`, "Attribution 4.0 International" | `LICENSE-CODE`, MIT, copyright (c) Microsoft Corporation | Names no licence | None found |
| MicrosoftDocs/powershell-docs | `c142a568eefad9841eb4beb39b0265ffff9a182c` | `LICENSE.md`, "Attribution 4.0 International" | `LICENSE-CODE.md`, MIT, copyright (c) Microsoft Corporation | Says MIT applies to code and the Creative Commons licence to documentation | None found |

Short quotes, with attribution: the MIT files open with "The MIT License (MIT) Copyright (c) Microsoft Corporation". The documentation files are the standard Creative Commons Attribution 4.0 International text, and start with "Attribution 4.0 International".

## Notes per repo

- azure-docs: the copy is a sparse clone of `articles/` plus licence files and the README (see the manifest), so licence files elsewhere in the tree (for example under include folders) were not checked. Not yet known.
- azure-docs-cli: the README says nothing about licences, so the licence files are the only evidence.
- azure-docs-powershell: same as azure-docs-cli. The README mentions the Contribution License Agreement, which concerns contributors, not readers.
- powershell-docs: the only one of the four whose README agrees with its files in words.
- All four archives also hold a `ThirdPartyNotices` file. It was not read for this task and is out of scope. Not yet known: whether it adds terms for material inside the docs.
- The Creative Commons text has no copyright holder line, so the credit names Microsoft Corporation from the MIT file and from `learn-snapshot-manifest.md`. This is an inference, marked as such in each pin.

## What this changes

Four new pin records in `content/kb/pins/` with `licenceCheck: read`. This agrees with the licence column of `learn-snapshot-manifest.md`. It differs from the Entra pin, where the LICENSE file and the README disagree: here no such disagreement was found.

## Assumptions left in the pins

- `branch: main` was not read from the archive. Assumption.
- `status: live` means open as far as we know. No retirement notice was read for these four. Not yet known.
- `pathScope` is a proposal covering the main content folders in each copy. Records may only cite paths under it.
