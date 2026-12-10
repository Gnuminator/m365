# Spike S10: how much of Learn is public, and how big is a mirror

Result note for issue #57. Date of measurement: 2026-12-03.

## Short answer

1. The plan to bulk copy the endpoint management docs from public MicrosoftDocs repos is at risk. In this session the Intune repo (`memdocs`) and the Defender repo (`defender-docs`) could not be reached as public repos. Microsoft announced on 23 September 2026 that it will retire many public documentation repos by the end of 2026. Defender docs were already reported as moved to private repos in May 2024.
2. Some repos are still public and fully readable today: Entra, PowerShell, Azure PowerShell and Azure CLI. These cover the identity slice and the reference side of the tools slice.
3. Text is small, pictures are large. The identity docs are 58 MB of text and about 1 GB of images.
4. The 50 page sample could not be done from here (see "Not done"). Nothing below claims a covered share for Learn as a whole.

## Verified: what we measured

Method: shallow clone (`--depth 1`) of each repo, then counted files and sizes on disk. Licence files were read, not only the README label.

| Repo | Reachable | Markdown pages | Text size | Images | Image size | On disk with git data | Licence file for docs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MicrosoftDocs/entra-docs | yes | 5,104 | 58 MB | 10,951 | 1,019 MB | 2.0 GB (git part 908 MB) | see warning below |
| MicrosoftDocs/powershell-docs | yes | 3,113 | 38 MB | 79 | 23 MB | 89 MB | CC-BY-4.0 (`LICENSE.md`), MIT for code |
| MicrosoftDocs/azure-docs-powershell | yes | 54,502 | 461 MB | 8 | 1 MB | 492 MB | CC-BY-4.0 (`LICENSE`), MIT for code |
| MicrosoftDocs/azure-docs-cli | yes | 161 (plus 14,907 yml) | 3.6 MB | 60 | 3 MB | 261 MB | CC-BY-4.0 (`LICENSE`), MIT for code |
| MicrosoftDocs/azure-docs | listed (HEAD found), not cloned | not measured | not measured | not measured | not measured | not measured | not read |
| MicrosoftDocs/memdocs (Intune) | no | not known | not known | not known | not known | not known | not known |
| MicrosoftDocs/defender-docs | no | not known | not known | not known | not known | not known | not known |

Other names tried that were not reachable as public repos: `memdocs-pr`, `defender-endpoint-docs`, `microsoft-365-docs`, `windows-docs-pr`, `windows-itpro-docs`, `azure-docs-rest-apis`, `learn-pr`, `microsoftgraph-docs-pr`, `graph-docs`, `sccm-docs-pr`, `microsoft-365-docs-pr`. "Not reachable" means a git read asked for a login, which GitHub does for private or missing repos. We cannot tell the two apart from here.

## Warning: the Entra licence files disagree

In `entra-docs`, the `LICENSE` file is the MIT licence. The README says the docs are under CC-BY-4.0 and the MIT licence is for code only. The README and the file contradict each other. Until that is settled, treat Entra text as "CC-BY-4.0 per the README, MIT per the file". Both allow copying with attribution, so the practical risk is low, but we should keep the attribution notice and record this.

## Verified: what Microsoft has said

- 23 September 2026 Tech Community post, "Changes to Microsoft Learn's public documentation repositories" (the page body did not load for us; only its title and summary did).
- Secondary reports (a blog post and an Office 365 IT Pros article, both late September 2026): many public documentation repos will be retired by the end of 2026, external contributions end, sample code and open source project repos are unaffected. Neither names the repos or states licence terms.
- Not stated anywhere we could read: which repos, the date per repo, whether the licence on already published history changes, whether the Learn MCP server or an export stays available.

## Not done, and why

- **50 page sample.** The sandbox blocks `learn.microsoft.com` (HTTP 403 from the egress proxy), so page metadata (`original_content_git_url`) could not be read. Needed to finish: either allow that host for the session, or run the sampler on the owner's computer. A 50 page sample is cheap once the host is reachable.
- **Endpoint management repos.** Sizes for `memdocs` and `defender-docs` are Not yet known because they are not reachable.
- **Whole of Learn.** No measured figure.

## Assumptions (not verified)

- Assumption: the full Intune repo would be in the same range as `entra-docs`, roughly 50 to 150 MB of text and 1 to 3 GB with images, going by similar page counts. Not measured.
- Assumption: all of public Learn text is in the low single digit GB range, with `azure-docs` the biggest part. Not measured.
- Assumption: the private repos are private, not renamed. We could not confirm either way.

## Where a mirror could live

Text only is small enough for any of these, so size does not decide it.

| Option | Fits text only | Fits with images | Comment |
| --- | --- | --- | --- |
| Private GitHub repo | yes | no, images push a repo toward the size where GitHub complains | Fine for markdown. Keep images out. |
| a private host | yes | yes, if it has disk space (Not yet known) | Good for the search index and a working copy. |
| Cloud storage | yes | yes | Best for images and snapshots. Cost is small. |

Recommendation (a recommendation, not a decision): keep text only in a private repo with the licence and attribution files, keep images out until a page needs one, and keep the search index on the home server.

## What this changes

The mirror plan assumed memdocs and defender-docs were open. The closest verified fact is that they are not reachable now and Microsoft is closing many more by year end. If we want a durable copy, the window to snapshot what is still public is short (about four weeks). Entra, PowerShell, Azure PowerShell and Azure CLI can be cloned today. The decision for the owner is in the pull request description.
