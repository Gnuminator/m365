# Audit notes

Human readable audit notes live here, one per batch: `docs/audits/<batch>-<YYYY-MM-DD>.md`. Start from `TEMPLATE.md`. The shape comes from `docs/design/audit-procedure.md` section 6, and that page wins if the two differ.

Machine readable ledgers (one JSON file per audit, with a schema and validator) live in `content/audits/`, not here. They belong to task #444. Do not put JSON in this folder or prose notes in that one.

First audit note: `docs/research/audit-slice1-knowledge.md` (task #269, the 7 records from the first slice). It stays in `docs/research/` and is linked here instead of moved, so older links keep working.

The auditor must be a session that did not write the batch. No source text beyond a short quote with attribution, no credentials, no real tenant names.
