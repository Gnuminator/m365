# 0007: Take Graph facts from the metadata and permissions data, not from the Graph docs repo

Status: DECIDED autonomously on 2026-12-03 (tell-after tier). The owner can say "undo". Part of epic #83.

## Decision
For the Graph half of slice 1 we pin `microsoftgraph/msgraph-metadata` (paths, methods, enums) and `microsoftgraph/microsoft-graph-devx-content` (permission names per path). We do not pin or copy from `microsoftgraph/microsoft-graph-docs-contrib` for now.

In plain words: the Graph documentation repo carries two licence texts that disagree, and one of them forbids derived works. The two data repos are plain MIT and hold what facts need. So we use them and leave the docs repo alone until someone resolves the licence.

## What was found (Verified on 2026-12-03, commit fd931766 of the docs repo)
- `LICENSE` is the Creative Commons Attribution 4.0 text.
- `LICENSE.md` says the repo is under Creative Commons Attribution-NonCommercial-NoDerivs 3.0 United States, for "Microsoft Office Documentation", and reserves all other rights.
- The README has no licence statement.
- The docs repo is the only public place that holds the Intune device configuration and compliance page text, so this has a cost, see below.

## Choices inside the decision

| Choice | Chosen | Alternative | Reason |
| --- | --- | --- | --- |
| Graph source for operations and enums | msgraph-metadata OpenAPI (MIT) | Docs repo api pages | MIT is clear, the file has methods, paths and enums. The docs repo licence is contradictory |
| Graph source for permissions | devx-content `permissions/new/permissions.json` (MIT) | Docs repo permission includes | The OpenAPI file has no permission names (checked). The permissions file maps each permission to paths and methods and marks least privilege |
| Docs repo | Not pinned. Reconsider after the licence is read by a person | Pin it with a note | A NoDerivs term would make our reworded records a problem. Facts like a path or a permission name are probably not protected, but we are not lawyers (Assumption), so we avoid the question |

## Cost
- No page text from the Graph docs repo, so no descriptions of what an operation does beyond the one line in the OpenAPI file.
- Intune compliance API pages exist only there (about 85 pages). Compliance operations still come from the OpenAPI paths, but explanations stay lookup only, with the lower trust labels already planned for Intune.
- Not yet known: whether `permissions.json` is as complete as the Learn permissions reference. The extraction task samples it.

## What this does not decide
- Whether the Entra licence disagreement (README says CC-BY-4.0, `LICENSE` file is MIT) matters. Both allow copying with credit. Recorded on the pin.
- Whether to ask Microsoft about the Graph docs licence. That would be the owner's call and is not needed now.

## Reason
Task #92. A pin needs a licence we have read and understood, and this one cannot be understood from the files.
