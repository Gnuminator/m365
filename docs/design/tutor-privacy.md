# Tutor privacy: what we store about a learner

Task #532, area #166, epic #164. Written for a future tutor (`docs/design/staying-current-and-tutor.md` section 3). Nothing here builds anything. The tutor is backlogged, so this is the rule it must follow when it is built.

## The rule

**Default: store nothing.** A tutor session keeps what a learner says and does only for the length of that session. When the session ends, it is gone. No profile, no history, no log of questions, on our side or in a repo.

Anything stored is opt-in, per learner, for a stated reason, and the learner can delete it at any time.

## Why the default is nothing

- **Learners paste things.** A learner who is stuck will paste an error, a screenshot description, a policy or a tenant name. That can hold tenant ids, user names, addresses, tokens or secrets. We cannot filter reliably, so the safe rule is to not keep it. The tutor also tells the learner not to paste secrets (tutor rule 4 in the tutor options document).
- **The first audience is working admins.** Anything they type may describe their employer's systems. Exam learners come later (project memory). Both are better served by a tutor that forgets.
- **The repos are public or may become public.** Anything written into a repo must be treated as published. A learner profile never goes in a repo.
- **Nothing here needs it yet.** A lesson can be tailored from what the learner says at the start of the session ("I know Intune basics, I am studying SC-300").

## What the tutor may keep in the session

The learner's stated goal and level, the lesson so far, and the answers to practice questions, so it can adapt within the session. This is working memory, not storage. If the tool that runs the tutor writes transcripts by itself, that is outside our control: say so to the learner (**Not yet known** for each way the tutor may be run, see the options document).

## Opt-in storage, if a learner asks to be remembered

The options, with a recommendation. All are off by default.

| Option | What is kept | Where | Good | Catch |
| --- | --- | --- | --- | --- |
| A. Local file the learner owns | A small profile file: goal, level, topics done | On the learner's own machine, never uploaded by us | Learner controls and deletes it. No server, no account | Not shared across devices. The learner must keep the file |
| B. Browser storage | The same profile | The browser, on a site-based tutor | Easy for non-technical learners | Shared computers leak it. Cleared by accident. Assumption: a site tutor will exist, which is not decided |
| C. An account on a server | The profile, possibly history | A server we run | Works across devices | We become a keeper of personal data: law, security, deletion requests, hosting cost. Ask first, and not before there is a clear need |

**Recommendation: A first.** It keeps the promise "we never hold your data". B only if a site tutor ships. C is parked until a real reason shows up, and it is an ask-first decision for the owner.

## What a stored profile may hold

Allowed: goal, level (`beginner`, `intermediate`, `advanced`), exam codes, list of record or lesson ids completed, dates.

Never allowed: free text from the learner, tenant ids or names, user names or email addresses, anything the learner pasted, any secret. A profile is made of ids and labels from our own vocabularies, so there is nothing personal to leak. A check can reject any other field.

## Rules that follow

1. Store nothing unless the learner asks, in plain words, and sees what will be kept.
2. Keep ids and labels only, no free text.
3. Give the learner a way to see the profile and delete it in one step.
4. Never write a learner profile, transcript or example question taken from a learner into a repo, an issue or a PR.
5. No analytics or query log on tutor use by default. What may be logged if that ever changes is the question of #541 (query logging rule). Until that rule exists, the answer is nothing.
6. Reader and writer split applies (`docs/design/ingestion-safety.md`): text a learner pastes is untrusted text. A session that reads it must not hold a write tool, and a learner's text never becomes a record.

## Not yet known

- Which way the tutor will be run (a Claude Code or Cowork skill, a site, or both) and what each keeps on its own. This decides how much of the rule we can enforce.
- Whether the friend who will pilot it wants any memory at all. Ask before building A.
- Legal duties if a server ever stores personal data (option C). Not researched here, and this is not legal advice.
