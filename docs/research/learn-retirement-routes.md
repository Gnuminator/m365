# Routes to Learn docs that Microsoft is retiring or has made private

Result note for the follow-up to spike S10 (#57). Measured 2026-12-03. Read with `learn-public-coverage.md` and `learn-snapshot-manifest.md`.

## Short answer

Recommended route: **public forks**, which we already used. Memdocs (Intune) and defender-docs text is now saved from forks, with the Microsoft licence and attribution kept. Next best is **Software Heritage** as an independent check of the forks, once someone with open internet access can test it. Learn MCP and Learn pages are for spot checks, not for bulk storage.

## Routes compared

| Route | Licence | Freshness | Completeness | Effort | Status |
| --- | --- | --- | --- | --- | --- |
| 1. Public forks of the Microsoft repos | Same as the original repo: CC-BY-4.0 for docs (file read in the memdocs fork), MIT for code. Defender and Entra have the MIT file versus CC-BY README conflict | memdocs fork head 2026-09-02, defender-docs fork head 2026-09-08. Newer forks exist for defender-docs (to 2026-09-21), not checked in depth | Full text and yml in the repo. We left out images | Done, about 30 minutes | Verified |
| 2. Software Heritage (archive.softwareheritage.org) | Same as the original repo, since it holds the git content | Not yet known. Assumption: it crawls public GitHub repos, so it may hold history up to the day a repo went private | Not yet known. Assumption: whole git history, which also gives old versions | Medium. Needs a host the sandbox can reach, or the owner's computer | Not tested: the sandbox blocks it (HTTP 403) |
| 3. Wayback Machine (web.archive.org) | The copy of a GitHub web page is not the git content. Copies of rendered Learn pages fall under Learn terms (personal, non-commercial), not CC-BY | The owner's memdocs link is dated 2026-05-11 | Single web pages only, no bulk path | High per page, no bulk | Not tested: the sandbox blocks it. The owner says the memdocs page opens there |
| 4. Learn MCP connector | Content is the rendered Learn page. Assumption: Learn terms, so fine to read for checking facts, not to bulk store | Current, since it reads live Learn | Search and page fetch, not a repo | Low | Not in this session. The owner's account has it. Not yet known whether it keeps working once the repos are private |
| 5. Learn page sources and metadata | Rendered pages: Learn terms. The source link in a page (`original_content_git_url`) will point at a repo we cannot reach | Current | Page by page | High for bulk | Not tested: the sandbox blocks learn.microsoft.com |

## What is verified about the forks

- Six separate forks of memdocs (merill, penguinscript, nicholasswhite, iLexxG, hmohamed01, Arkert) sit on the same commit `4b5429d`, a Microsoft sync merge dated 2026-09-02. Five forks of defender-docs (velahuer, rmca14, johntrogan, KansasChrisSmith, Erfantls) sit on `3d56088`, dated 2026-09-08. The saved copy was taken from merill/memdocs and Erfantls/defender-docs. Several unrelated forks agreeing on one commit is good evidence they are unmodified.
- Not checked: that these commits are the last public state of the originals. Microsoft may have pushed later changes before closing the repos.
- Where the saved copy lives: the private repo Gnuminator/m365-docs, folder `sources/`, with `MANIFEST.md` for commits and licences. Archives of the same text are also in the project shared folder `learn-snapshot/`.
- Third party sites that mirror rendered Learn pages (for example repos named `defender-docs-mirror`) are not used. They copy Learn pages, not the licensed source, and their terms are unclear.

## Risks and Assumptions

- Assumption: forks can be deleted or stop syncing, so the saved copy in `m365-docs` is the durable part. Keep it private until a launch decision.
- Assumption: CC-BY-4.0 on the saved text allows our use with attribution. The README of defender-docs and Entra says CC-BY-4.0 for docs while the LICENSE file says MIT. Both allow copying with attribution. We keep the notice either way. A lawyer has not looked at this.
- Not yet known: whether Microsoft's retirement changes the licence of what was already public. It does not, as far as we can tell, since a licence grant on published text is not withdrawn by closing a repo. That is our reading, not legal advice.
- The saved text goes stale. Plan: keep this as the baseline and use Learn MCP spot checks and the change feeds to catch changes to the facts we actually use.

## Recommendation

1. Keep the fork copy as the baseline (done).
2. Ask the owner to test one Software Heritage lookup for MicrosoftDocs/memdocs and defender-docs from his computer. If it holds history, it becomes the independent check and a source of older versions.
3. Use Learn MCP and feeds for freshness of specific facts only, not for bulk storage.
4. Do not build on Wayback pages or third party mirrors.
