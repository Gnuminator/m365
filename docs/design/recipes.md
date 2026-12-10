# Recipes: the clean-up template

Task #510, area #150, epic #148. Every recipe that creates something ends with a teardown. This page is the template for that last part, an outline of the script that checks nothing is left behind, and one sample recipe that uses it. It builds nothing and runs nothing.

Status: **Proposed.** The owner has not decided. Labels: **Known** (read in a file named here), **Assumption** (believed, not read or tested), **Not yet known**, **Proposed**.

It builds on `docs/design/content-model.md` (the Recipe fields `goal`, `prerequisites`, `risks`, `undo`, `verifyIt`, `runs` and `secretsPolicy` in section 3.2, and the testing tenant rules in section 8) and `docs/design/tenant-evidence.md` (nothing from a real tenant enters the repo). If this page disagrees with `content-model.md`, that page wins.

**Not yet known:** the teardown rules of task #518 (`docs/design/lab-teardown.md`) are not written yet, and the verifier script is task #520. This template is written so that #518 can replace any part of it. Where #518 disagrees, #518 wins. The recipe's own `undo` field (reverse the change) and this clean-up (remove what the exercise created) are different things: `undo` puts the tenant back as it was, clean-up removes the test objects.

## 1. The template

A recipe that creates anything carries a **Clean-up** block with these five parts. A recipe that creates nothing says "Nothing created" and stops there.

| # | Part | What it says |
| --- | --- | --- |
| 1 | **Resources created** | A table: what, in which service, name, and the command or portal path that created it. Every object the recipe makes is listed, including ones created as a side effect (role assignments, secrets, federated credentials, diagnostic settings). If it is not in this table, the clean-up does not know about it |
| 2 | **How to list them** | The exact way to find them again, by a name prefix or a tag the recipe sets at creation (for example every object is named with the prefix `recipe-<id>-`). Listing must not depend on memory. If a service cannot be tagged or prefixed, the table says so and the listing step names the id to save at creation time |
| 3 | **Delete order** | The order that removes dependants before what they depend on, with the reason for each step that is not obvious. The reverse of the creation order is the default |
| 4 | **What survives a delete** | Anything that stays after the delete (soft-deleted objects, reserved names, retained logs, billing for the current period) and what to do about it, or a plain statement that it is left alone and why |
| 5 | **Verify nothing remains** | The checks that prove the clean-up worked, as a list of queries with the result that means clean. Section 2 below outlines the script that runs them |

Rules for every clean-up block:

- It lists only objects the recipe created. A clean-up never deletes by a wide pattern, never deletes a resource group it did not create, and never runs in a production tenant (`content-model.md` section 8).
- No tenant id, subscription id, real name or secret appears in it. Commands use placeholders (`<tenant>`, `<subscription>`) and the Contoso names the rooms already use.
- A step that deletes data is written so that it can be read first: the list step comes before the delete step, and a reader can stop between them.
- Whoever follows it cold records the result in the recipe's `runs` entry. A clean-up that was not run in a test is labelled **Not run**.

## 2. Verifier outline

The verifier (script is task #520, not written) takes a recipe's clean-up table and answers one question: is anything from this recipe still there? Outline only.

1. **Input.** The recipe id, the tenant reference nickname (never the real name) and the name prefix or ids from the table. No credentials in arguments.
2. **Read only.** It only lists. It never deletes. A person or the recipe's own delete step does that. This keeps the verifier safe to run twice.
3. **One check per row of the table.** Each row yields one of: `gone` (not found), `present` (still active), `soft-deleted` (not active but recoverable, see part 4 of the template), or `could-not-check` (no access, rate limit, error). `could-not-check` is never counted as clean.
4. **Result.** A clean run means every row is `gone`, or `soft-deleted` where the recipe says that is accepted. Anything else exits non-zero and prints the rows that are not clean.
5. **Output.** One line per row and a count, with nothing from the tenant beyond object names the recipe itself chose. No ids, no secrets.
6. **Test.** A fixture based test, as for `scripts/kb/pin-status.mjs`: a fake responder returns canned answers, so the test needs no tenant and no network.

## 3. Sample recipe: a Key Vault with an OIDC app registration

Epic #148 asks for one sample. This is it, as an example of the template. **Nothing here was run.** No tenant was used. Commands are written from general knowledge and marked **Assumption**: they were not read from a pinned source, and the Azure documentation snapshot we hold (`azure-docs`, commit `a6ba86c`) contains no Key Vault article, so Key Vault behaviour below is not checked against a source. Only the Entra statements in part 4 were read.

**Goal.** An app registration that signs in with OpenID Connect (OIDC) federation, so no secret is stored, and a Key Vault the app may read one secret from. Illustrative only: the real recipe needs its own brief (`docs/design/guide-brief.md`), records and test run.

**1. Resources created**

| What | Service | Name | Created by |
| --- | --- | --- | --- |
| Resource group | Azure | `recipe-kvoidc-rg` | `az group create` (Assumption) |
| Key Vault | Azure Key Vault | `recipe-kvoidc-kv` (a vault name must be globally unique, so the real recipe adds a short random suffix; Assumption) | `az keyvault create` (Assumption) |
| One secret | Key Vault | `recipe-kvoidc-secret` with a dummy value | `az keyvault secret set` (Assumption). The value is never a real secret |
| App registration | Microsoft Entra ID | `recipe-kvoidc-app` | `az ad app create` (Assumption) |
| Service principal for the app | Microsoft Entra ID | same name | `az ad sp create` (Assumption) |
| Federated credential on the app | Microsoft Entra ID | `recipe-kvoidc-fic` | `az ad app federated-credential create` (Assumption) |
| Role assignment: read secrets on the vault | Azure RBAC | the app on the vault scope | `az role assignment create` (Assumption) |

**2. How to list them.** Everything carries the prefix `recipe-kvoidc-`. List by that prefix: the resource group and its contents with `az resource list --resource-group recipe-kvoidc-rg`, the app with `az ad app list --display-name recipe-kvoidc-app`, the role assignment with `az role assignment list --scope <vault resource id>` (all Assumption, not run). Save the app's object id and the vault's resource id when they are created, because a display name is not unique in Entra.

**3. Delete order**

1. Remove the role assignment first, so nothing is left pointing at a vault that goes away.
2. Delete the federated credential, then the app registration. The service principal goes with the app registration (Assumption: check the behaviour before the recipe is published).
3. Delete the Key Vault, then the resource group.
4. Only after step 3, decide about the survivors in part 4.

**4. What survives a delete**

- **Known, read:** an application registration is soft deleted. It can be restored for 30 days and is then permanently deleted. A "Hard delete application" also exists (`entra-docs` pin `entra-docs-670712f0`, file `docs/architecture/recover-from-deletions.md`, the table of delete events and the section "Soft deletions" at lines 25 to 50; this file is outside the pin's `pathScope` of the two slice-1 folders, so a record citing it needs the scope widened first). So after step 2 the app is not active, but it is still recoverable for 30 days. Verification must report it as `soft-deleted`, not `present`.
- **Assumption, not read:** a deleted Key Vault is also kept in a soft-deleted state, and its name stays reserved until it is purged, which blocks creating a vault of the same name. If purge protection is on it cannot be purged early. The recipe should state its choice and test it in a tenant. Not yet known: the retention period and the default for new vaults today.
- Log and billing records are outside the recipe and are left alone.

**5. Verify nothing remains**

| Check | Result that means clean |
| --- | --- |
| Resource group `recipe-kvoidc-rg` does not exist | `gone` |
| No active app registration named `recipe-kvoidc-app` | `gone` |
| Deleted items list (Microsoft Graph "List deleted items", `directory/deletedItems`) shows the app | `soft-deleted`, accepted for 30 days. Hard delete it only if the recipe says so |
| No role assignment at the vault scope for the app | `gone` |
| Deleted vaults list shows `recipe-kvoidc-kv` | `soft-deleted` (Assumption), accepted, name stays reserved |

**Not yet known:** whether the vault purge step belongs in the recipe or in the lab teardown rules (#518), who owns the subscription the lab runs in, and when a demo tenant exists to run this at all (`content-model.md` section 8). Until a test run exists, this recipe stays at the label **Not run**, and a Recipe cannot be published without a test run (`content-model.md` section 3.2).
