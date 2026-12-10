# Record migrations

One small file per version step, named `001-to-002.mjs` (from, to, three digits). Each exports `up(record)` and returns the changed record. The runner `scripts/kb/migrate.mjs` sets the new `schema` value itself. No real step exists yet: all record types are at version 1 (decision 0005).
