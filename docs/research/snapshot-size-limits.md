# How large can the snapshot repo comfortably be on GitHub

Task #420, area #309, epic #104. Read 2026-12-03. Read with `learn-snapshot-manifest.md`.

## Short answer

Our 104 MB of tarballs is far under every GitHub limit. The real risk is not today's size but re-snapshots: each new version of a compressed tarball is stored whole in git history, so size grows with every refresh, not with every source. Staying under GitHub's recommended 1 GB means we add new sources freely but refresh archives rarely, or keep refreshed archives outside git (release assets, see below).

## What GitHub documents (quoted, read 2026-12-03)

How these were read: the pages were fetched through a fetch agent in this session (the sandbox itself blocks docs.github.com, HTTP 403). None of the three pages shows a revision date, only the footer "GitHub Inc. © 2026", so the date read is the only date we can give. Short quotes only. Treat the numbers as current on the date read, and re-read before relying on them for a launch decision.

| Topic | What the page says | Page |
| --- | --- | --- |
| File warning | Git warns when a file is added or updated above 50 MiB: "larger than 50 MiB, you will receive a warning from Git." The push still goes through | About large files on GitHub |
| File block | "GitHub blocks files larger than 100 MiB." Larger files need Git LFS | About large files on GitHub |
| Browser upload | "the file can be no larger than 25 MiB" | About large files on GitHub |
| Repo size recommendation | Keep repositories small: "ideally less than 1 GB, and less than 5 GB is strongly recommended" | About large files on GitHub |
| On-disk size | 10 GB, measured on the `.git` folder | Repository limits |
| Single object | "The recommended maximum limit is 1MB. This is enforced at 100 MB." | Repository limits |
| One push | Enforced at 2 GB | Repository limits |
| Release asset per file | "Each file included in a release must be under 2 GiB." | About releases |
| Release asset count | "Up to 1000 release assets may be associated with a single release." | About releases |
| Release total size | "There is no limit on the total size of a release, nor bandwidth usage." | About releases |

Pages:
- https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github
- https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits
- https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases

Not checked: Git LFS storage and bandwidth quotas and prices for our plan (GitHub Free). The about-large-files page says release binaries must stay under the Git LFS per-file limit for the plan, which we have not read. Not yet known: whether a private repo has any limit different from a public one beyond what these pages say.

## Our size today

From `learn-snapshot-manifest.md` and the checksum list (`learn-snapshot-sha256.txt`): five tarballs of about 106 MB in total (decimal, entra 10.2, powershell-docs 7.4, azure-docs-powershell 31.8, azure-docs-cli 14.9, azure-docs 42.1). Largest single file 42 MB, under the 50 MiB warning. Two more repos (memdocs, defender-docs) are stored unpacked in `Gnuminator/m365-docs`; their size on disk is **Not yet known** (4,349 and 2,823 text files).

## Growth estimate (Assumption, not measured)

`docs/research/e5-e8-sources.md` (task #412) does not exist yet, so there is no per-candidate list. Basis: the seven repos we hold range from about 7 to 42 MB compressed each.

| Case | Assumption | Result |
| --- | --- | --- |
| Add 10 more sources once, 5 to 40 MB each | Same text only, no images, compressed like the current ones | 50 to 400 MB more, so about 150 to 500 MB total. Under the 1 GB recommendation |
| One file grows past 50 MiB | A source such as `azure-docs` with its include files and images could pass it (our copy is only `articles/`) | Warning only, but over 100 MiB it is blocked. Split the archive or use LFS or a release asset |
| Re-snapshot all five archives every week | A new tarball does not delta against the old one in git, so each refresh adds about 106 MB to `.git` | About 10 weeks to pass 1 GB, about 47 weeks to pass 5 GB. This is the case to design against |
| Unpacked text instead of tarballs (as for memdocs and defender-docs) | Git compresses and deltas text files across commits | Much smaller growth per refresh. Not measured |

## What this means for the follow-up (#421)

- Release assets are a workable fallback for large or often refreshed archives: per file under 2 GiB, no stated total limit. Our largest file is 42 MB.
- Unpacked text in git grows more slowly per refresh than new tarballs (Assumption, test it before choosing).
- Recommendation for #421: keep the first copy as is, refresh by committing unpacked text where possible, and put any re-packed tarball in a release rather than in history.
