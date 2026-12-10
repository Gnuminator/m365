# Learn text snapshot: manifest, licence and attribution

Taken 2026-12-03 as a safety copy while Microsoft retires many public docs repos (see `learn-public-coverage.md`). Text only: markdown, yml and yaml files plus licence files. No images. Unmodified raw copy.

Where it lives now: the project shared folder, `learn-snapshot/` (private to the project). This is a stopgap. Where it lives long term is open, see the follow-up issue linked in the pull request.

| Repo | Commit | Commit date | Archive | Files | Size (compressed) | Docs licence (file read) | Code licence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MicrosoftDocs/entra-docs | `670712f` | 2026-12-03 | entra-docs.tar.gz | 5,263 | 9.8 MB | README says CC-BY-4.0; the LICENSE file is MIT. Conflict, treated as both | MIT |
| MicrosoftDocs/powershell-docs | `c142a56` | 2026-12-02 | powershell-docs.tar.gz | 3,171 | 7.1 MB | CC-BY-4.0 (`LICENSE.md`) | MIT (`LICENSE-CODE.md`) |
| MicrosoftDocs/azure-docs-powershell | `4e9d1fe` | 2026-12-02 | azure-docs-powershell.tar.gz | 54,546 | 31 MB | CC-BY-4.0 (`LICENSE`) | MIT |
| MicrosoftDocs/azure-docs-cli | `c4a31fc` | 2026-12-03 | azure-docs-cli.tar.gz | 15,071 | 15 MB | CC-BY-4.0 (`LICENSE`) | MIT |
| MicrosoftDocs/azure-docs | `a6ba86c` | 2026-12-03 | azure-docs.tar.gz | 16,114 | 41 MB | CC-BY-4.0 (`LICENSE`) | MIT |
| MicrosoftDocs/memdocs (Intune), taken from a public fork (merill/memdocs) | `4b5429d` | 2026-09-02 | sources/memdocs | 4,349 md and yml | not packed | CC-BY-4.0 (`LICENSE` read, README agrees) | MIT |
| MicrosoftDocs/defender-docs, taken from a public fork (Erfantls/defender-docs) | `3d56088` | 2026-09-08 | sources/defender-docs | 2,823 md and yml | not packed | `LICENSE` file is MIT, README says CC-BY-4.0 for docs (same conflict as Entra) | MIT |

In this repo the files are unpacked under `sources/<repo>/`. The archive names are the project folder copies. The two fork rows were taken from forks, not from Microsoft's own repos, which are no longer reachable. Evidence that the forks are unmodified: six separate forks of memdocs (merill, penguinscript, nicholasswhite, iLexxG, hmohamed01, Arkert) point at the same commit, and five forks of defender-docs point at the same commit. Their head commits are Microsoft's own sync merges. Still an Assumption: nobody has compared them byte for byte with the original, which we cannot reach. The defender-docs fork is five weeks older than the newest fork we saw, and nothing proves it is the very last public state.

Full commit ids: memdocs fork 4b5429df8b47046c6b251e572ee61199fb5d4a5d, defender-docs fork 3d5608854e760090e1120514cb5774664690f7ec, entra-docs 670712f015d2cca4e3dc40cbd2cfc3c3fdc09c65, powershell-docs c142a568eefad9841eb4beb39b0265ffff9a182c, azure-docs-powershell 4e9d1fe52d69921b10ec24d3fe06e796386e22d4, azure-docs-cli c4a31fc11e54a415caccff0ff7ecd31b3bdca38f, azure-docs a6ba86c1a2eeba5b2dc30cb1b9eaf3b29b97e5cf.

Notes:
- `azure-docs` was taken with a sparse clone limited to `articles/`, the licence files and the readme, so its page count is only the articles. Its include files and images are not in the archive.
- The other three archives hold every markdown and yml file in the repo, including include files and repo plumbing, not only articles.
- Not yet known: whether the Entra licence conflict matters in practice. Both licences allow copying with attribution.

## Checksums

`SHA256SUMS` in this folder holds the SHA-256 of the five archives (standard `sha256sum` format, taken 2026-12-03). A copy lives in the repo at `docs/research/learn-snapshot-sha256.txt`, so the hashes survive if this folder is lost. Check with `scripts/kb/verify-snapshot.sh <this folder>` (in the repo `Gnuminator/m365`). It prints one line per file and exits non-zero on a mismatch or a missing file. The two unpacked fork repos in `Gnuminator/m365-docs` have no archive and no hash here; git commit ids pin them.

## Attribution text to keep with any use

> Contains documentation from Microsoft, copyright Microsoft Corporation, from the repository named in the table above at the commit named there, licensed under the Creative Commons Attribution 4.0 International Public License (https://creativecommons.org/licenses/by/4.0/). Code samples are under the MIT License. Not endorsed by Microsoft. [State any changes made.]

Rules for our own use: keep this manifest with the copy, say when we changed something, never use Microsoft names or logos as ours (the repos' README files say the licences do not grant that), and keep the copy private until a launch decision.
