"""Drive a Microsoft Learn practice assessment in a real Chrome window on your own PC.

Runs locally. Reads each question from the page, looks the answer up in the saved Learn pages
(scripts/search), asks the claude CLI to answer ONLY from the passages, checks every quote, clicks
the answer, and after submit reads the correct answers to build a gap list.

You open Chrome with this script, sign in yourself and open the assessment yourself. The script
never touches your login. One question at a time, human pace.

Private data (questions, passages, answers) goes to --private-dir, which must be outside every git
repository. The public gap list has question numbers, our letters, results and Learn page links only.

Commands:
  python3 scripts/exam-driver/drive.py inspect  --profile DIR
  python3 scripts/exam-driver/drive.py run      --profile DIR --index INDEX.sqlite --baselines DIR
                                         --private-dir DIR [--limit 5] [--dry-run]
  python3 scripts/exam-driver/drive.py review   --profile DIR --private-dir DIR --public-out FILE.md

Assumption: the DOM of the practice assessment is not yet known. `inspect` prints the shape of the
current page with all text replaced by lengths, so you can paste it into the thread. The default
selectors are generic (radio and checkbox inputs, buttons named Next or Submit). Questions the
script cannot read (drag and drop, ordering, yes/no grids) are left for you to answer by hand.
"""
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "search"))
import exam  # noqa: E402

LETTERS = "ABCDEFGHIJKLMNOP"

EXTRACT_JS = r"""
() => {
  const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const ctl = [...document.querySelectorAll('input[type=radio],input[type=checkbox],[role=radio],[role=checkbox]')]
    .filter(e => vis(e) || (e.id && document.querySelector('label[for="'+e.id+'"]') && vis(document.querySelector('label[for="'+e.id+'"]'))));
  if (!ctl.length) return {options: [], stem: '', kind: 'none'};
  const label = e => { let t = '';
    if (e.id) { const l = document.querySelector('label[for="'+e.id+'"]'); if (l) t = l.innerText; }
    if (!t) { const l = e.closest('label'); if (l) t = l.innerText; }
    if (!t) t = e.getAttribute('aria-label') || '';
    if (!t) t = (e.parentElement ? e.parentElement.innerText : '');
    return t.trim().replace(/\s+/g, ' '); };
  const opts = ctl.map((e, i) => ({i, text: label(e), checkbox: e.type === 'checkbox' || e.getAttribute('role') === 'checkbox'}));
  let anc = ctl[0];
  while (anc && !ctl.every(c => anc.contains(c))) anc = anc.parentElement;
  let stem = '';
  const fs = anc && anc.closest('fieldset');
  if (fs && fs.querySelector('legend')) stem = fs.querySelector('legend').innerText;
  else { let up = anc; for (let k = 0; k < 4 && up && up.parentElement; k++) { up = up.parentElement;
      if (up.innerText && up.innerText.length > opts.map(o => o.text).join('').length + 20) break; }
    stem = (up ? up.innerText : '');
    for (const o of opts) stem = stem.replace(o.text, ''); }
  return {options: opts, stem: stem.trim().replace(/\s+/g, ' ').slice(0, 4000), kind: opts.some(o => o.checkbox) ? 'multi' : 'single'};
}
"""

SKELETON_JS = r"""
() => { const walk = (e, d) => { if (d > 14) return ''; const kids = [...e.children];
  const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').length;
  const attrs = ['id','role','type','name','for','aria-checked','class'].filter(a => e.getAttribute(a) !== null)
    .map(a => a + '=' + (a === 'id' || a === 'for' ? '<' + e.getAttribute(a).length + 'ch>' : e.getAttribute(a).slice(0, 40))).join(' ');
  return '  '.repeat(d) + '<' + e.tagName.toLowerCase() + (attrs ? ' ' + attrs : '') + '>' + (own ? ' text:' + own : '') + '\n' + kids.map(k => walk(k, d + 1)).join(''); };
  return walk(document.body, 0); }
"""


def launch(profile, pw):
    return pw.chromium.launch_persistent_context(profile, channel="chrome", headless=False,
                                                 viewport=None, args=["--start-maximized"])


def pick_page(ctx):
    pages = ctx.pages
    return pages[-1] if pages else ctx.new_page()


def ask_claude(prompt):
    r = subprocess.run(["claude", "-p"], input=prompt, capture_output=True, text=True, timeout=600)
    if r.returncode != 0:
        raise RuntimeError("claude CLI failed: " + r.stderr[:300])
    m = re.search(r"\{.*\}", r.stdout, re.S)
    if not m:
        raise RuntimeError("claude CLI gave no JSON")
    return json.loads(m.group(0))


ANSWER_PROMPT = """You answer one exam question using ONLY the evidence below, which are passages from saved
Microsoft Learn pages. Do not use memory. If the passages do not clearly settle it, say not covered.
Never guess. Quote exactly: a quote must be one unbroken piece of one passage, at least 4 words, no ellipsis.
For a multi question choose exactly {select} options and give one quote per chosen option.

Reply with JSON only:
{{"status": "answered" or "not_covered", "answer": ["B"], "confidence": "high|medium|low",
  "evidence": [{{"option": "B", "url": "...", "quote": "..."}}], "why": "only if not_covered"}}

{packet}
"""


def answer_one(q, index, baselines, work):
    packets, commit = exam.prepare([q], index, top=3)
    packet = exam.render_packets(packets, commit)
    try:
        a = ask_claude(ANSWER_PROMPT.format(select=q["select"], packet=packet))
    except Exception as e:  # noqa: BLE001
        a = {"status": "not_covered", "why": "answerer error: %s" % e}
    a["id"] = q["id"]
    res = exam.finalize([q], [a], baselines)[0]
    with open(os.path.join(work, "q%03d.json" % q["id"]), "w", encoding="utf-8") as f:
        json.dump({"question": q, "result": res, "answer_raw": a}, f, indent=1)
    return res


def click_nav(page, pattern):
    btn = page.get_by_role("button", name=re.compile(pattern, re.I))
    if btn.count() == 0:
        btn = page.get_by_role("link", name=re.compile(pattern, re.I))
    if btn.count() == 0:
        return False
    btn.first.click()
    return True


def cmd_inspect(args):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        ctx = launch(args["--profile"], pw)
        input("Open the assessment on a question page, then press Enter here... ")
        page = pick_page(ctx)
        print(page.evaluate(SKELETON_JS))
        data = page.evaluate(EXTRACT_JS)
        print("options found: %d, kind: %s, stem length: %d" % (len(data["options"]), data["kind"], len(data["stem"])))
        ctx.close()
    return 0


def cmd_run(args):
    from playwright.sync_api import sync_playwright
    priv = args["--private-dir"]
    exam.guard_output(priv)
    work = os.path.join(priv, "run-" + time.strftime("%Y%m%d-%H%M%S"))
    os.makedirs(work)
    limit = int(args.get("--limit", 0)) or 10 ** 6
    dry = "--dry-run" in args
    n = 0
    with sync_playwright() as pw:
        ctx = launch(args["--profile"], pw)
        input("Sign in, open the assessment on question 1, then press Enter here... ")
        page = pick_page(ctx)
        while n < limit:
            data = page.evaluate(EXTRACT_JS)
            if not data["options"]:
                print("No answer options found on this page. Stopping so you can check.")
                break
            n += 1
            letters = LETTERS[:len(data["options"])]
            q = {"id": n, "type": data["kind"], "select": 2 if data["kind"] == "multi" else 1,
                 "stem": data["stem"], "options": {letters[o["i"]]: o["text"] for o in data["options"]}}
            if data["kind"] == "multi":
                m = re.search(r"(?:choose|select)\s+(\w+)", data["stem"], re.I)
                words = {"one": 1, "two": 2, "three": 3, "four": 4, "1": 1, "2": 2, "3": 3, "4": 4}
                if m and m.group(1).lower() in words:
                    q["select"] = words[m.group(1).lower()]
            res = answer_one(q, args["--index"], args["--baselines"], work)
            if res["status"] == "ANSWERED":
                print("Q%d: %s (%s)" % (n, ",".join(res["answer"]), res["confidence"]))
                if not dry:
                    ctls = page.locator("input[type=radio],input[type=checkbox],[role=radio],[role=checkbox]")
                    for letter in res["answer"]:
                        idx = letters.index(letter)
                        target = ctls.nth(data["options"][idx]["i"])
                        if target.evaluate("e => e.tagName") == "INPUT":
                            target.check(force=True)
                        else:
                            target.click()
            else:
                print("Q%d: NOT COVERED (%s). Answer it yourself, then press Enter." % (n, res["why"]))
                input()
            time.sleep(1.5)
            if not click_nav(page, r"^(next|continue)"):
                print("No Next button. If this was the last question, submit it yourself.")
                break
            time.sleep(1.5)
        print("Stopped after %d questions. Private files: %s" % (n, work))
        input("Press Enter to close Chrome... ")
        ctx.close()
    return 0


REVIEW_PROMPT = """This is the text of one question page from a Microsoft practice assessment result review. Extract
the correct answer. Reply with JSON only: {{"correct": ["B"], "you_were_right": true or false or null,
"learn_links": ["https://learn.microsoft.com/..."], "fact": "the documented fact the answer rests on, in your
own words, no question or option wording"}}. Use letters A, B, C... in the order the options appear.

{text}
"""


def cmd_review(args):
    from playwright.sync_api import sync_playwright
    priv = args["--private-dir"]
    exam.guard_output(priv)
    ours = {}
    runs = sorted(d for d in os.listdir(priv) if d.startswith("run-"))
    if not runs:
        raise SystemExit("no run folder in %s" % priv)
    work = os.path.join(priv, runs[-1])
    for f in sorted(os.listdir(work)):
        if f.startswith("q") and f.endswith(".json"):
            d = json.load(open(os.path.join(work, f), encoding="utf-8"))
            ours[d["question"]["id"]] = d["result"]
    rows = []
    with sync_playwright() as pw:
        ctx = launch(args["--profile"], pw)
        input("Open the result review on its first question, then press Enter here... ")
        page = pick_page(ctx)
        for n in sorted(ours):
            text = page.inner_text("body")
            with open(os.path.join(work, "review%03d.txt" % n), "w", encoding="utf-8") as f:
                f.write(text)
            try:
                r = ask_claude(REVIEW_PROMPT.format(text=text[:12000]))
            except Exception as e:  # noqa: BLE001
                r = {"correct": [], "learn_links": [], "fact": "review read failed: %s" % e}
            o = ours[n]
            if o["status"] != "ANSWERED":
                verdict = "not covered"
            elif r.get("correct") and sorted(r["correct"]) == sorted(o["answer"]):
                verdict = "right"
            elif r.get("correct"):
                verdict = "wrong"
            else:
                verdict = "unread"
            rows.append((n, ",".join(o["answer"]) or "none", ",".join(r.get("correct") or []) or "?", verdict,
                         r.get("fact", ""), " ".join(r.get("learn_links") or [])))
            if not click_nav(page, r"^(next|continue)"):
                break
            time.sleep(1.5)
        ctx.close()
    right = sum(1 for r in rows if r[3] == "right")
    out = ["# Practice exam run: gap list (public side, safe to store)", "",
           "Score by our answers: %d right of %d read. No question or option text below." % (right, len(rows)), "",
           "| Q# | Our letter | Correct letter | Result | Fact in our words | Learn pages |", "|---|---|---|---|---|---|"]
    for r in rows:
        out.append("| %d | %s | %s | %s | %s | %s |" % r)
    pub = args["--public-out"]
    with open(pub, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print("\n".join(out))
    return 0


def parse(argv):
    flags = {}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--dry-run":
            flags[a] = True
            i += 1
        else:
            flags[a] = argv[i + 1]
            i += 2
    return flags


def main(argv):
    if len(argv) < 2 or argv[1] not in ("inspect", "run", "review"):
        print(__doc__)
        return 2
    args = parse(argv[2:])
    return {"inspect": cmd_inspect, "run": cmd_run, "review": cmd_review}[argv[1]](args)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
