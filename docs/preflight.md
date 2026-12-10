# Preflight and CI

One command runs every check, and CI runs the same command. Run it before every push.

```
npm run preflight
```

(or `sh scripts/preflight.sh`). It needs python3 and Node 20 or newer, and installs nothing.

What it checks:

1. Room content: `content/validate.py` (structure, index, hints, dashes).
2. Knowledge base records: `content/validate_kb.py` checks every record in `content/kb/` against `content/schema/`, plus the rules between records, and `content/tests/` tests the validator itself. See `docs/design/kb-record-format.md`.
3. Secrets: `scripts/secret-scan.mjs` looks for high confidence secret shapes (private keys, GitHub, AWS, Slack, Anthropic and OpenAI style keys, Azure storage and shared access keys and SAS signatures, Entra client secrets, JWTs) in every file git would commit. It prints the rule, file and line, never the matched text. A reviewed false positive goes in `scripts/secret-scan-allow.txt` as `<path> <rule>`. It does not catch a password in plain words or a tenant id, so the ingestion safety rule and review still matter. Decision: the owner said yes on 3 Dec 2026 (issue #187).
4. No em or en dashes anywhere in the repo's text files.
5. JavaScript syntax of everything under `js/`, `tests/` and `scripts/`.
6. Engine tests and secret scan tests in `tests/` (Node's built-in test runner), including that every shipped room passes the engine's own check.

CI (`.github/workflows/ci.yml`) runs the same script on every pull request and on main. If main goes red, fixing it comes before any new work.

Add a check only when a real failure shows it is needed. Not included yet: lint and formatting, a browser smoke test (issue #9), Guide and Checklist validation (issue #32). Nothing here assumes a site framework.
