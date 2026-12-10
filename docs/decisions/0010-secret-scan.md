# 0010: Secret scan in preflight

Status: DECIDED by the owner on 2026-12-03.

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread, answering "Automatic secret scan before commits: yes or no?" with "3 yes" (message at 19:12 UTC). The design below was written by us to fit that answer.

## Decision in one sentence

`npm run preflight` runs `scripts/secret-scan.mjs`, which fails when a file git would commit contains a high confidence secret shape.

## Why

Scheduled sessions act under the owner's GitHub login and run unattended, so a secret written into a file would reach a private repo with nobody looking. Preflight already runs before every push and in CI, so one more step catches it at both places.

## How it works and what it does not do

- Scans tracked files and new files that are not ignored. Skips binary files and files over 2 MB.
- Rules: private key blocks, GitHub tokens, AWS access key ids, Azure storage and shared access keys, SAS signatures, Entra client secrets, JWTs, Slack tokens, Anthropic and OpenAI style keys.
- Prints rule, file and line, never the matched text.
- A reviewed false positive goes in `scripts/secret-scan-allow.txt` as `<path> <rule>`.
- Does not catch a password in plain words, a tenant id, or a secret in a shape we have no rule for. It is a safety net, not a guarantee. The ingestion safety rule and independent review still apply.
- If a secret is ever found after a push, rotate the credential. Removing the file is not enough.

## Alternatives considered

- GitHub's own secret scanning: not offered for private repos on Free (Assumption, not checked today).
- A third party scanner such as gitleaks: broader rules, but a new dependency and a download in CI. Not now.
- Do nothing and rely on review: rejected, reviewers see diffs, not secret shapes, and sessions run unattended.

## Not yet known

How many false positives real content will produce. The test fixtures cover each rule once.

## Control plane note

This changed `scripts/preflight.sh`, which is on the guardrail list (decision 0011), so the owner merges changes to the scanner, its allow list, its tests and preflight by hand.
