# Practice exam driver

Drives a Microsoft Learn practice assessment in your own Chrome, answers only from the saved Learn pages, and builds a gap list. Code: `scripts/exam-driver/drive.py` (browser) and `scripts/search/exam.py` (lookup and quote rules).

## Why a local script

It reads the page itself (the HTML), so it does not depend on screen pixels or key presses, and your sign-in stays in your own Chrome profile. Answers come from the claude CLI on your PC (your subscription, no API key). Assumption: the claude CLI is installed and signed in there.

## What stays private

Question text, options, passages and answers are written only to `--private-dir`, which must be outside every git repository (the script refuses otherwise). The public gap list has question numbers, letters, results, a fact in our own words and Learn links. Do not commit anything from the private folder.

## One-time setup on the PC

1. Clone `m365` and `m365-baselines` (public repos).
2. `pip install playwright` (Chrome itself is used, no browser download needed).
3. `python3 -I scripts/search/build.py PATH\m365-baselines C:\exam\index.sqlite`

## Run

1. `inspect`: opens Chrome, you open a question page, the script prints the page shape with text replaced by lengths. Paste it in the thread if reading fails.
2. `run --limit 5 --dry-run`: reads and answers five questions without clicking. Check the output.
3. `run --limit 5`, then the full run. A question the script cannot read or cannot answer from quotes stops and waits for you to answer by hand. It never guesses.
4. After each question the script clicks the assessment's own "Check answer" button, reads the solution, the right or wrong icon and the Learn links from the question frame, and logs the result. At the end it prints and saves a public gap list (`gap-list.md` in the run folder). The `review` command (reading the final results pages) is a fallback.

Seen on the real MD-102 practice assessment (Dec 16 2026, inspect output): the question is inside an iframe named `ElementDisplayFrame`; answer controls are `input.ITSMCOptionMarker`; the stem is `.ITSStemText`; "Mark for review" checkboxes sit in the same frame and are ignored; the Next button is in the outer page. Assumption: the "Check answer" button has class `answer-check` and the solution appears in `.SOLUTION` (seen as structure only, not yet run against the real page).

## How an answer is found (Dec 16 trial lessons)

The first dry run on a real MD-102 assessment handed over all 3 questions: the pages were in the baselines, the search just did not find them from long scenario questions, and one quote was retyped slightly wrong. So each question now goes through:

1. Mechanical searches: the whole stem, the sentence that actually asks the question, and, per option, phrasings built from the option and that sentence only (the scenario text is left out, it floods the search).
2. A query-planning call: the claude CLI writes up to 8 short queries in Microsoft's own terms (feature, setting or action names). Memory is allowed here for wording the search only, never for the answer.
3. The answer call sees all passages and may ask for up to 2 more search rounds.
4. If a quote fails the exact check, one repair call gets the closest real page lines and must copy from them, otherwise it answers not covered.

Every answer still needs an exact passing quote per chosen option.

Q1 of the first dry run, diagnosed on the real run file: the quote was real content but rewritten. The model turned one table row (`| action | description |`) into "Actions: x; Description: y", labels that are not on the page, so the exact check rightly rejected it (nothing invented, nothing spliced from two places). The check is unchanged. Two fixes: the prompt now says to quote one cell or the whole row as printed, and the repair round now ranks page lines by how many of the quote's words they hold (skipping table header rows), which puts the real row first (verified on the real page: rank 1 of 3).

## Rules enforced in code

An answer is clicked only if every chosen option has its own exact quote that passes `check.py`, the number of choices matches the question, and confidence is high. Otherwise the script stops and hands the question to you. It also hands over yes/no grids (more than one option group), duplicate options, multi-selects with no stated count, a Next click that did not reach a new question, and a click that does not read back as checked. It never presses Submit. `--profile` and `--private-dir` must be outside every repo. The claude CLI runs with tools off in an empty folder (Assumption: `--tools ""` is accepted by your CLI version). The fact in the public gap list is dropped if it shares six words in a row with the question.

Not yet known: how drag and drop, ordering and yes/no grid questions look on the real page (not supported, left to you).
