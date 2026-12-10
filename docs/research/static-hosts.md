# Research: managed static hosts for an eventual public launch

Task #369, area #298, epic #282. Read on 4 December 2026. Nothing was created and nothing was signed up for.

Labels: **Read** (quoted or reported from the provider page at the address and date in the Sources section), **Assumption**, **Not yet known**. The page text was read through a web fetch helper, so it is a report of the page, not a copy. Pricing and limits change, so re-read before any decision.

## Why these three

- **Cloudflare Pages**: `docs/operating-model.md` section 9 describes managed static hosts in general.
- **GitHub Pages**: the repo is already on GitHub, so it needs no new account.
- **Netlify**, as the one more. Chosen because it has a free plan with a hard credit limit, so it cannot bill by surprise, and it is a common alternative to Cloudflare Pages. Vercel was not read and is not ruled out. Assumption: the two are close enough that one extra provider covers the question.

## Comparison

| Question | Cloudflare Pages | GitHub Pages | Netlify |
| --- | --- | --- | --- |
| Private repo on a free plan | Read: no Free plan restriction on the limits page, which says you can "manage both public and private repositories". Not yet known: whether the Git connection itself works for a private repo on Free, the limits page does not say | **No.** Read: "If the account that owns the repository uses GitHub Free ... the repository must be public." Private repos need Pro, Team or Enterprise | Not yet known. The pricing page does not state it. The page lists "Organization-owned private repos" as N/A on Free, and says "Private projects" on Free are an owner-only access setting, not private Git repo support (reported from a summary of the page) |
| Needs repo access or not | Not yet known. This page does not say whether the site can also be uploaded without connecting a repo | Yes, the site is published from a repository | Not yet known |
| Custom domain | Read: 100 per project on Free | Not yet known. Not read on the pages above | Not yet known |
| Build minutes | Read: 500 builds a month on Free, 1 build at a time, 20 minute build timeout | Read: no minutes figure. Soft limit of 10 builds an hour (does not apply with a custom GitHub Actions workflow). Deployments time out after 10 minutes | Read: no build minutes mentioned. 300 credits a month on Free with a hard limit, 1 concurrent build |
| Size limits | Read: up to 20,000 files per site on Free, 25 MiB per file | Read: published site no larger than 1 GB, source repo recommended 1 GB | Not yet known. Credits are metered: "Web Bandwidth ... 1 GB transferred ... 20 credits" |
| Bandwidth | Not yet known on the page read | Read: soft limit of 100 GB a month | Metered in credits, no fixed Free allowance stated on the page (reported from a summary) |
| Public by default | Not yet known | Read: "GitHub Pages sites are publicly available on the internet, even if the repository for the site is private (if your plan or organization allows it)" | Not yet known |

## What it means for this project

- **GitHub Pages is out while the repo is private on GitHub Free.** Decision 0003 keeps the free plan. The Assumption in the task is confirmed by GitHub's own page. GitHub Pages also makes the site public, which fits a launch but not a private preview.
- **Cloudflare Pages is the best fit on facts read so far.** Its limits are far above the size of this site (Assumption: the site is a few thousand small files, not checked here), and Cloudflare is already in use. Open question that matters: whether a private GitHub repo on Free can be connected. That is Not yet known, and it decides whether the repo must go public (see `docs/runbooks/go-public.md`) or the build must be uploaded by a script.
- Netlify is a reasonable backup, but its private repo support on Free is Not yet known and needs one more read before it counts.

## Recommendation

Keep Cloudflare Pages as the first choice, as section 9 says, and settle one fact before launch work starts: can a private GitHub repo on the Free plan be connected to Cloudflare Pages, or is direct upload needed? Do not sign up to test it until the owner says yes, since that is an account action.

## Sources

All read on 4 December 2026.

- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/ (page says "Last updated Nov 28, 2026")
- GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits (no date on the page)
- Creating a GitHub Pages site: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site (no date on the page)
- Netlify credit-based pricing plans: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/ (page shows "Last updated: Oct 30, 2026"). The helper returned about two thirds of this long page verbatim and summarised the rest, so every Netlify row about private repos and bandwidth is weaker than the others.

## Not yet known

- Cloudflare Pages: private GitHub repo on Free, direct upload, public by default.
- GitHub Pages and Netlify: custom domain limits.
- Netlify: private repo support, Free bandwidth allowance, size limits.
- Vercel: not read.
