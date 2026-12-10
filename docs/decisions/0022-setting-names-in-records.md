# 0022: How a portal setting or Graph property is named in a record

Status: DECIDED autonomously on 2026-12-04 (tell-after tier), as task #353 under epic #281. The owner can say "undo". It adds a naming rule and changes no record and no schema.
Tier: tell-after

## Decision

Two records about the same setting must share one **setting key**. The key is the Graph resource and property path, plus the value when the setting is an enum, written as `graph:<resource>.<property path>` or `graph:<resource>.<property path>=<value>`. The portal label, the Intune settings catalog id and the PowerShell parameter are **aliases** kept next to it, never the key. When a setting has no Graph property, the key is `portal:<service>/<menu path>` and the record says so.

In plain words: name a setting by what the API calls it, because that name does not change when the portal is redesigned, and keep the portal wording as a label people can search for.

## Why this matters

Records are linked by id (decision 0014), but nothing today says two records are about the *same* setting. Without a shared key, one record can say "requires a compliant device" and another "device must be marked compliant", and nobody notices when they disagree. A key lets a script group records by setting and compare their claims.

## The four options, tried on real settings

The settings come from the slice-1 records (`content/kb/knowledge/`) and the Graph facts they sit beside (`content/kb/facts/`). What is in the repo is **Known**. What is not in the repo is marked **Not yet known** and not guessed.

| # | Setting (in the slice-1 records) | A. Portal label | B. Graph resource and property path | C. Intune settings catalog id | D. PowerShell parameter |
| --- | --- | --- | --- | --- | --- |
| 1 | The compliant device requirement (records `ca-compliant-device-supported-platforms`, `ca-compliant-device-needs-compliance-policy-first`) | Our records call it "the compliant device requirement". The exact portal wording is an Assumption, the records quote no label | `conditionalAccessPolicy.grantControls.builtInControls=compliantDevice`. Known: the enum `conditionalAccessGrantControl` lists `compliantDevice`, fact `graph-enum-conditionalaccessgrantcontrol` | None. This is a Conditional Access control in Entra, not an Intune setting. Assumption: it has no catalog id | Not yet known. Not read in any record |
| 2 | The hybrid joined requirement (record `ca-hybrid-joined-supported-platforms`) | "hybrid joined device". Same Assumption about the exact wording | `...builtInControls=domainJoinedDevice`. Known: the same enum lists `domainJoinedDevice`. Note the API name does not say "hybrid", so a reader cannot guess the match from the name alone, which is why the alias list matters | None (Entra control) | Not yet known |
| 3 | Report-only mode of a policy (record `ca-compliant-device-needs-compliance-policy-first`) | "report-only". Assumption about exact wording | `conditionalAccessPolicy.state=enabledForReportingButNotEnforced`. Known: fact `graph-enum-conditionalaccesspolicystate` lists it. The long API value has no plain English relation to "report-only" | None | Not yet known |
| 4 | Edge InPrivate counts as a noncompliant device (record `ca-compliant-device-supported-platforms`) | A statement in the docs, not a menu label | **No Graph property.** The records and facts hold none for this behaviour | None | None |

### How each option held up

| Option | Stable over time? | Unique? | Machine checkable? | Findings from the four tries |
| --- | --- | --- | --- | --- |
| A. Portal label | No. Portal menus are renamed and moved often (our own caveats say so) | Often not: one label can sit in several places | No | Cannot be a key. It is what readers search for, so keep it as an alias |
| B. Graph resource and property path | Yes, as long as the API version is pinned. The enum values are pinned to a commit in our facts | Yes, within one resource | Yes. A script can check the value exists in the pinned enum fact | Worked on 1, 2 and 3. Fails on 4, which needs the fallback |
| C. Intune settings catalog id | Likely, but Not yet known | Likely | Only if the catalog is snapshotted, which no task does yet | Does not exist for 1 to 4. It would apply to Intune device settings, none of which are named in the slice-1 records. Keep as an alias when one exists |
| D. PowerShell parameter | Mostly, but cmdlets are renamed and wrapped | Often not unique across modules | Only with the module help snapshotted. Not yet known | Not usable on these four. Keep as an alias when a record cites it |

## Rules (decided)

1. **Key.** One key per setting, in the form above. It is lower case where the API is, and copied exactly as the API spells it (`compliantDevice`, not `compliant-device`). The API name is case sensitive.
2. **Same setting, same key.** Before writing a record, search `content/kb/` for the key. If a record uses it, the new record links to it in `related` and must not contradict it. If they differ, it is a conflict to report (finding kind `contradiction`), not to hide.
3. **Aliases.** The record keeps the portal label as written in the cited page, and the settings catalog id and PowerShell parameter when it cites them. Aliases are search help, and each is marked Assumption until its source is read.
4. **No Graph property.** Use `portal:<service>/<menu path>`, for example `portal:entra/conditional-access/policies`, taken from the cited page, and add the words "no Graph property known" to the record's caveat. For a behaviour that is not a setting at all (try 4), use no key and say so. Re-check at each review: if a Graph property appears later, add the `graph:` key and keep the `portal:` key as an alias.
5. **Version.** The Graph key is for the v1.0 surface at the pinned commit. A beta only property is written `graph-beta:` and is never treated as the same setting as a v1.0 one.
6. **Where it lives.** Not yet decided: the field name and the schema change. Proposed: an optional `settingKey` string field on Knowledge and Fact records, checked by the validator against the pattern `^(graph|graph-beta|portal):`. That is a schema change under epic #281, not made here.

## What this does not decide

- The schema field and its validator check (a task under #281).
- Whether every existing record needs a key. Not yet known. Start with new records and the seven slice-1 records.
- Intune settings catalog ids and PowerShell parameters for real, until a task snapshots them.

## Revisit on:
The first time two records are found to describe the same setting with different keys, or when the settings catalog is snapshotted.
