# S1: can sessions and Actions clone Microsoft docs repos

Trial for issue 56. Run on 2026-12-03. Plain words first, details below.

## Short answer

Two of the three repos we planned to use cannot be cloned at all, from a session or from GitHub Actions. They fail the same way in both places, so the cause is on the GitHub side, not our network. The Graph metadata repo and the Entra docs repo clone fine in both places.

## What was tried

Command for each repo (shallow, no file contents until asked for, one folder only):

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/<repo>.git
git sparse-checkout set <folder>
```

## Results

| Repo and folder | Session (cloud container) | GitHub Actions (ubuntu-latest) |
| --- | --- | --- |
| `MicrosoftDocs/memdocs`, `intune` | FAILED, 0 s | FAILED, 0 s |
| `MicrosoftDocs/defender-docs`, `defender-endpoint` | FAILED, 0 s | FAILED, 0 s |
| `microsoftgraph/msgraph-metadata`, `openapi` | OK, 20 s, 12 files, 570 MB, .git 11 MB | OK, 18 s, 12 files, 570 MB, .git 11 MB |
| `MicrosoftDocs/entra-docs`, `docs` (extra, added because it is the identity slice) | OK, 65 s, 16211 files, 1.1 GB, .git 909 MB | OK, 53 s, 16211 files, 1.1 GB, .git 909 MB |

Status: Verified for every row above (Actions run on pull request 67, workflow `s1-clone-test`).

## The refusal, exactly as shown

For both failing repos, in the session and in Actions:

```
fatal: could not read Username for 'https://github.com': terminal prompts disabled
```

Git asks for a login when GitHub answers "not found" to an anonymous request. That is what GitHub does for a private repo, a renamed repo, or a repo that no longer exists. The sibling repos `MicrosoftDocs/entra-docs` and `MicrosoftDocs/azure-docs` answer `ls-remote` normally in the same session, so the network and the proxy are not the problem.

Also tried in the session:

- `MicrosoftDocs/intune-docs`, `MicrosoftDocs/defender-endpoint-docs`, `MicrosoftDocs/microsoft-365-docs`: same failure. These are guesses at other names, not known names.
- The session tool for attaching repos (`add_repo`) answered that `memdocs` and `defender-docs` were not found or not accessible.
- The GitHub web and API hosts answer 403 from the session proxy for everything not attached, so only `git` over https works for public repos. Learn (`learn.microsoft.com`) did not connect from the session at all (curl status 000). Not yet known whether that is a block or a one-off.

## Not yet known

- Why `memdocs` and `defender-docs` fail. Likely private or moved by Microsoft (Assumption). Needs a check from the owner's own browser: open `https://github.com/MicrosoftDocs/memdocs` and `https://github.com/MicrosoftDocs/defender-docs` while logged out.
- Where the Intune and Defender for Endpoint articles live now, if not in those repos.
- Whether the full `azure-docs` repo is practical. It answers, but it was not cloned. Entra alone is 1.1 GB for one folder, so size planning is needed.

## Size notes

- Graph `openapi` is 570 MB of YAML, mostly `beta` (282 MB) and `v1.0` (174 MB). Only 12 files, so it is a few very large files.
- Entra docs is 1.1 GB, but media files are probably most of it (Assumption, not measured). Sparse checkout of only the `.md` files would be smaller. Worth measuring when the real sourcing trial runs.

## Recommendation

Collect in both, with a clear split.

1. **Actions does the scheduled collecting.** It worked as well as a session, it is free to run on a schedule, it needs no session usage, and the 1.1 GB sizes are no problem on a runner. This matches the goal that staying current must run without the owner.
2. **Sessions do the reading and improving.** A session can clone the smaller repos on demand (Graph in 20 s, Entra in 65 s), so a session never has to wait on Actions for a spot check.
3. **Intune and Defender need a different source until the repo question is answered.** The first slice (endpoint management) depends on `memdocs` and `defender-docs`, so this blocks it. Options: (a) the owner checks the two repos logged out and tells us what he sees, (b) find the current repo names, (c) fall back to the Learn MCP connector for these two areas. Recommended: do (a) and (b) first, it takes minutes; (c) is the fallback but is slower and uses usage.

Decision needed from the owner: none to merge this note. The repo check in (a) is the one thing only he can do.
