# Tenant evidence rule

What from a real tenant may enter this repo, and how it is redacted first. Task #513, area #315, epic #152.

The repo may become public (licence decision, #566), so treat every file as public from the first commit.

## What a test keeps

- Kept: the written result of a test (what was done, what happened, date, product version or portal build), and JSON output with every id stripped.
- Not kept: screenshots. A screenshot hides ids in places nobody checks (tabs, breadcrumbs, URLs, avatars). Describe the result in words instead. If a screenshot is ever needed, that is a new decision, not a quiet exception.
- Never kept: tenant ids, tenant domains, user principal names or email addresses of real people, device names from a real tenant, subscription ids, tokens or secrets.

## How to redact

1. Replace a tenant domain with `contoso.onmicrosoft.com` and a company domain with `contoso.com`, `fabrikam.com` or `example.com`.
2. Replace a user with `user@contoso.com` or `admin@contoso.com`.
3. Replace a tenant id or subscription id with `00000000-0000-0000-0000-000000000000`.
4. In JSON output, replace every `id`, `tenantId`, `userPrincipalName`, `mail` and `deviceName` value, then read the result once more by eye. The test below catches the common shapes, not all of them (**Assumption**: a reviewer still reads the evidence).
5. Never paste a token or secret. The secret scan (`scripts/secret-scan.mjs`) catches JWT shaped text, but do not rely on it.

## The check

`tests/tenant-evidence.test.mjs` scans every file git would commit and fails on:

| Rule | Matches | Placeholders that pass |
| --- | --- | --- |
| `tenant-domain` | a name followed by `.onmicrosoft.com` | `contoso`, `fabrikam`, `example`, `yourtenant`, `tenant`, `mytenant` |
| `tenant-guid` | a GUID on the same line as the word tenant or subscription | the all zero GUID, `12345678-1234-1234-1234-123456789012`, `aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee` |
| `email-address` | any email address | `example.com`, `contoso.com`, `fabrikam.com`, `northwind.com`, any domain ending in `.example`, `.invalid`, `.test` or `.localhost` (reserved by RFC 2606), GitHub and Anthropic no reply addresses |

It prints the rule, file and line, never the matched text, so a failing run does not copy the value into a log. It runs inside `npm test`, so inside `npm run preflight` and CI.

Why a test and not a preflight rule: `scripts/preflight.sh` is a guardrail path that only the owner merges by hand. A test file in `tests/` runs in the same place without touching it.

## Reviewed false positives

`docs/design/tenant-evidence-allow.txt` (frozen) and every file in `docs/design/tenant-evidence-allow.d/` list `<path> <rule>` pairs. New pairs go in a new file in that folder, see `docs/design/record-pr-fragments.md`. Graph docs contain placeholder GUIDs near the word tenant, for example. Add a pair only after a human or an independent reviewer looked at the match. A pair silences one rule in one file, nothing wider.

## Limits

- The check only sees these three shapes. A tenant name written as plain text, a device name or a user display name passes. **Not yet known** how often that happens.
- A GUID with no tenant or subscription word on its line passes by design, since object ids are everywhere in Graph docs.
- Files over 2 MB and binary files are skipped.
