# 0002: Content model

Status: DECIDED by the owner on 2026-12-03 (the three questions below). The rest of the model is autonomous or tell-after choices, listed in the content model section 10. Full model: `docs/design/content-model.md`.

## Decision in one sentence

Content is plain files, one folder per item, in ten types (Room, Guide, Recipe, Checklist, Setup, Explainer, Note, Path, Source, Media), each carrying a trust label, a review date and sources, with indexes generated rather than hand kept.

## The owner's answers

1. Publish items checked against docs but not tested in a tenant: YES, labelled. This covers the label policy and the private preview only; public launch stays an ask-first decision. Recipes are excluded until tested.
2. Test tenant: a demo tenant, still to be arranged. Not yet known: when, and which licences.
3. Media: screenshots in the repo beside the item (option B). Video is far-off backlog, except possibly video for Play. Host chosen then.

## Alternatives considered for the format

- All JSON: simple to check, poor for prose and diffs.
- A hosted CMS: friendly editing, but a new account, a cost and a place content can drift from git. Not advised now.
- A database: more than a content site needs. Not advised.

## Reason

Plain files keep the framework choice open (decision 0001), keep everything reviewable in a PR, and let the operating model's audit and auto-merge rules apply, extended with trust levels, a test lane and a refresh lane.

## Not yet known

See section 11 of the content model.
