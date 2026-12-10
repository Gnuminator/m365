# Operating model (M365 project)

The general rules for how this project is run (roles, decision tiers and format, pull requests, merging, limits, usage, board) now live once in the shared repo **Gnuminator/claude-workspace**, file `docs/operating-model.md`. This file keeps only what is specific to the M365 project: hosting, rollout, and the decisions the owner has made here. Where this file and the shared one disagree on a project matter, this file wins.

Shared rules: https://github.com/Gnuminator/claude-workspace/blob/main/docs/operating-model.md (private repo, attach it to the project to read it).

Section numbers below (9, 10) are kept from the original so old links still make sense. Sections 1 to 8 moved to the shared file with the same numbers.

## 9. Hosting

The site is mostly static files (HTML, JavaScript, JSON content), so hosting is cheap and simple either way. The question is who can see it and how it reaches them.

Options:

| Option | What it is | Good for | Cost and catch |
| --- | --- | --- | --- |
| A private preview host, reachable only on a private network | The host serves the files to devices on that network | Private development and testing | Free; not reachable from outside |
| A private preview host plus a tunnel service | The host makes an outbound connection to a service which gives a public address | Showing it to a few people without opening anything on a router | Free tiers exist; needs a domain and an account; the tunnel exposes the host's content, not the network |
| A private preview host plus a port forward | A router forwards a port from the internet to the host | Fully self-hosted public site | Exposes the private network to the internet; needs dynamic DNS, TLS certificates, and ongoing patching. Highest risk, not recommended for a first launch |
| A private preview host plus a private VPN | The owner and invited testers connect privately | Private previews with no public exposure | Each viewer needs a client app |
| Managed static host (for example a static site service) | The host builds and serves the site from the repo | Public launch with the least maintenance | Free tiers are typical; the repo would need to connect to the host, which for a private repo needs a plan check |

Recommendation: develop and preview on a private host, behind a VPN or a login. When it is time to launch, move the public site to a managed static host and keep the private host as staging, rather than exposing it directly. This keeps the private network off the internet and removes server upkeep from the project. A self-hosted machine is optional and the project never depends on it.

Private preview: its own subdomain, served from the private host and reachable only through a VPN or an access login. No router port forwarding is needed. Keep the preview separate from any other service, so a mistake here cannot affect other services.

Launch, if it happens: point the same subdomain or a new domain at a managed static host. Creating a subdomain touches live DNS, so it is ask-first.

Repo privacy: the repository stays private until a launch decision. Nothing is published, announced, or made public, and no third-party service gets repo access, without an ask-first decision.

## 10. Rollout

1. Approve this document. Record decision 0001 (site framework).
2. Settle the content model first, then revisit the site framework (decision 0001, deferred).
3. Add CLAUDE.md, PR template, issue template, board, and a minimal preflight and CI (validate, lint, test).
4. Run the first batch of lanes (at most 3) with automatic merging for docs and content, and an auditor on every PR.
5. After the first batch, review what hurt, update this document, and switch on automatic merging for code once preflight and CI have run clean.
6. Add scheduled status runs once the board is in use.

This document is itself a living file: changes to it are ask-first.

## Decisions for the owner

Answered on 2026-12-03:

1. Autonomy tiers and "explain every real decision": yes.
2. Where status lives: GitHub Issues and Project, confirmed by the owner. Reasoning in section 4.
3. Merging: automatic with self-repair; major releases stay with the owner. Section 5.
4. Hosting: yes to the private-preview approach on a domain the owner already controls. Section 9.
5. Site framework: deferred. The owner questioned recommending Astro before the project is understood, and was right. See `docs/decisions/0001-site-framework.md`.

Nothing open except decision 5, which waits until the content model is settled.
