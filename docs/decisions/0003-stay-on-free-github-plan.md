# 0003: Stay on the free GitHub plan, planner merges after checks

Status: DECIDED by the owner on 2026-12-03.

## Decision
Do not upgrade GitHub. Branch protection and auto-merge on this private repo are not relied on. Instead the planner merges a PR only after the same checks pass: CI (once it exists), an independent review, and an up to date branch. Self-repair stays as described in section 5 of the shared operating model.

In plain words: "branch protection" means GitHub refuses direct changes to main, "auto-merge" means GitHub merges a PR by itself once checks pass, and "up to date branch" means the PR includes the latest main. On the free plan we do these by discipline instead of by GitHub settings.

The shared operating model (Gnuminator/claude-workspace) has been updated to match: main is protected by discipline, not by GitHub settings, while on the Free plan.

## Alternatives considered
- Upgrade to a paid plan so GitHub itself enforces the rules. Stronger enforcement, costs money.
- Stay free and let the planner enforce the rules. Chosen. Revisit if it proves too fragile.

## Reason
No spend needed, and the fallback was already part of the operating model. Whether the free plan supports these settings on a private repo was never verified, so nothing here depends on it.
