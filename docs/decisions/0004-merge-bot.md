# 0004: Install the shared merge bot

Status: DECIDED by the owner on 2026-12-03.

Date: 3 Dec 2026. Decided by: the owner, in the M365 project thread (message of 2026-12-03 14:30 UTC: "we need to automate that so the threads can merge as necessary").

## Decision in one sentence

M365 uses the shared merge bot from claude-workspace: agents add the label `ready-to-merge` and the bot merges when CI, the review comment and an up-to-date branch hold. The owner merges anything touching the operating model, CLAUDE.md or workflows.

## Where the reasoning is

The full decision, alternatives, limits and standing approval are in Gnuminator/claude-workspace, `docs/decisions/0002-merge-bot.md`. This file only records that M365 adopted it, with these project settings: protected paths set by the caller (since 3 Dec 2026, decision 0011: the guardrail list only, no longer the operating model, `CLAUDE.md` or all workflows), default block labels (`needs-owner`, `major-release`, `hold`), merge commits, and CI started on main after each merge.

## Not yet known

Live proof in this repo. The result is recorded in the claude-workspace decision file once the first PR has been merged by the bot.
