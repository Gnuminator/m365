# 0001: How the site is built (framework)

Status: DEFERRED. No choice is made and none is recommended yet. This replaces the unexplained "move to Astro" in PR 4, which should not merge. Revisit once the operating model and the content model (what kinds of pages exist, who writes them, how they are checked) are settled, because the right tool depends on those answers and we do not know them yet.

## The question in plain words

The site will grow from five escape rooms to hundreds of pages: guides, tools, checklists, rooms. Someone has to decide how those pages get turned into a website, and how we stop bad content (a typo in a room, a broken link, a missing field) from reaching visitors.

## What "a framework" and "Astro" mean

A web page is just a file a browser can open. For a few pages you can write those files by hand. For hundreds, people use a tool that takes content written in simple formats (text, JSON, Markdown) plus a template, and produces all the finished pages automatically. That kind of tool is called a static site generator, or a framework. Astro is one popular choice. It produces plain fast pages, adds almost no extra code for visitors, and lets us drop interactive pieces (like an escape room) into otherwise plain pages. It does not need a server. The finished site is just files, which fits your home server, Cloudflare Pages, or anything else.

Two other terms used below. "Typed content" means the tool checks every content file against a form (for example "every room needs a title, a difficulty and at least one puzzle") and fails the build if a file is wrong, so mistakes are caught before anyone sees them. "MDX" means Markdown with the ability to embed small interactive pieces in a guide.

## Why this matters

Today the repo is plain files with no build step. That works for five rooms. It starts to hurt when many agents edit the same hand-kept index files at once (they collide) and when nothing checks content automatically. The earlier plan chose Astro for those reasons but never put the alternatives in front of you, which is the failure this decision fixes.

## Options

| Option | In plain words | Good | Cost |
| --- | --- | --- | --- |
| A. Stay plain (no framework) | Hand-written HTML and JavaScript, as the engine prototype is | Nothing new to learn; simplest | Agents hand-edit indexes and collide; no automatic content checking; search, shared layout and generated indexes must be built by hand. Gets worse with every page |
| B. Astro | A generator that builds pages from content files and checks them, with room for interactive pieces | Catches bad content before it ships; generated indexes remove collisions; the room engine drops in as it is; output is static files for the home server or Cloudflare Pages; large community | One build step to run; a small amount of new tooling; versions need occasional updating (automated) |
| C. Eleventy or Hugo | Other generators of the same kind | Also simple and fast | Weaker content checking and weaker support for interactive pieces, so more custom work than B |
| D. A full web app framework (Next.js and similar) | A framework that runs a server | Most flexible | Needs a running server, more to host and secure, far more than a content site needs. Not advised |

## What we know and what we assume

Known (check before relying on it): Astro is open source and free to use, to our knowledge under a permissive licence; the finished output is plain static files. We have not verified the licence terms or current version in this document.

Assumed, not known:

- That the site will reach hundreds of pages. The goal says "expand", but the size and pace are not decided.
- That many agents will edit content at once, which is what makes hand-kept indexes collide.
- That automatic content checking is worth a build step. That is a judgment, not a measurement.
- That no option is badly wrong for a content site. Likely, but unproven; a short trial of one or two options would settle it.

## Recommendation

None yet. An earlier draft recommended B and presented it with more confidence than the evidence supports. The honest position is: the choice is reversible while content is stored as plain files (rooms are JSON today), so nothing is lost by waiting, and the decision should be made after the content model exists, ideally with a small trial of the leading options.

## What the owner has to do

Nothing now. We will bring this back as an ask-first decision with trial results when the content model is settled.

## Consequences if B is chosen later

- A site scaffold lane sets up Astro, moves the existing engine and rooms in without changing them, and adds the content checks to CI.
- The existing `content/validate.py` keeps running until the new checks replace it.
- Hosting stays as in `docs/operating-model.md` section 9. The earlier plan mentioned GitHub Pages; a managed static host is the likelier launch host, and the private preview comes from a private host.
