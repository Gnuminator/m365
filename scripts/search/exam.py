"""Practice-exam pipeline on top of the search layer. No AI inside: a model (or person) reads the
screenshots and the evidence, this script does the repeatable parts and enforces the rules.

Questions are Microsoft practice content. They must never enter a git repository. Every command
refuses an output folder inside a git work tree. Keep questions, packets and answers under
/mnt/project-files (private) or another folder outside any repo.

Step 1 (done by the reader of the screenshots) writes questions.json:
  [{"id": 1, "type": "single|multi|order|yesno", "select": 2,
    "stem": "question text", "options": {"A": "text", "B": "text"}}]
  type multi: "select" is how many to choose. type order: options are the items, the answer is the
  correct sequence of option letters. type yesno: options are the statements, the answer is the
  letters that are Yes.

Step 2 builds evidence packets (several phrasings per question and per option):
  python3 -I scripts/search/exam.py prepare QUESTIONS.json OUT_DIR --index INDEX.sqlite [--top 3]
  writes OUT_DIR/packets.md and OUT_DIR/packets.json

Step 3 (the answerer reads the packets, and may run ask.py again) writes answers.json:
  [{"id": 1, "status": "answered|not_covered", "answer": ["B"], "confidence": "high|medium|low",
    "evidence": [{"option": "B", "url": "https://learn.microsoft.com/...", "quote": "exact text"}]}]

Step 4 checks every quote and enforces the rules:
  python3 -I scripts/search/exam.py finalize QUESTIONS.json ANSWERS.json BASELINES OUT_DIR
  writes OUT_DIR/final.md (clean list to type in, then the cited detail) and OUT_DIR/final.json

Rules enforced in finalize, not left to instructions:
  - an answered question needs a quote that passes check.py for every chosen option (multi, yesno)
    or every step (order), and at least one quote for single
  - the number of chosen options must equal "select" (single is 1)
  - a failed quote, a missing quote or an unknown option letter turns the answer into NOT COVERED
    with the reason, never into a guess
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ask  # noqa: E402
import check  # noqa: E402

TYPES = ("single", "multi", "order", "yesno")


def in_git_tree(path):
    d = os.path.abspath(path)
    while not os.path.isdir(d):
        d = os.path.dirname(d)
    r = subprocess.run(["git", "-C", d, "rev-parse", "--is-inside-work-tree"], capture_output=True, text=True)
    return r.returncode == 0 and r.stdout.strip() == "true"


def guard_output(out_dir):
    """Refuse a folder inside a git work tree (also used for the Chrome profile, which holds cookies)."""
    if in_git_tree(out_dir):
        raise SystemExit("refusing: %s is inside a git work tree. Exam content must stay outside every repo" % out_dir)
    os.makedirs(out_dir, exist_ok=True)


def load_questions(path):
    with open(path, encoding="utf-8") as f:
        qs = json.load(f)
    seen = set()
    for q in qs:
        if q.get("type", "single") not in TYPES:
            raise SystemExit("question %s: type must be one of %s" % (q.get("id"), ", ".join(TYPES)))
        q.setdefault("type", "single")
        if q["id"] in seen:
            raise SystemExit("duplicate question id %s" % q["id"])
        seen.add(q["id"])
        if not q.get("stem") or not q.get("options"):
            raise SystemExit("question %s needs a stem and options" % q["id"])
        q.setdefault("select", 1 if q["type"] == "single" else len(q["options"]) if q["type"] == "order" else 2)
    return qs


def key_terms(text, cap=12):
    ts = [t for t in ask.terms(text) if len(t) > 2]
    return ts[:cap]


def question_sentence(stem):
    """The sentence that actually asks the question (the last one ending in ?), else the last sentence.
    Scenario text before it names products and users and dilutes the search."""
    parts = [x for x in re.split(r"(?<=[.?!])\s+", stem.strip()) if x.strip()]
    asking = [x for x in parts if x.endswith("?")]
    return asking[-1] if asking else (parts[-1] if parts else stem)


def _distinct(out, minimum, pad_terms):
    seen, uniq = set(), []
    for p in out:
        k = p.lower().strip()
        if k and k not in seen:
            seen.add(k)
            uniq.append(p.strip())
    i = 0
    while len(uniq) < minimum and i < len(pad_terms):
        extra = " ".join(pad_terms[i:i + 3])
        if extra.lower() not in seen:
            seen.add(extra.lower())
            uniq.append(extra)
        i += 1
    return uniq


def phrasings_for(stem, option=None):
    """At least 5 distinct phrasings.

    Question level: the whole stem, the asking sentence, its key nouns, and short forms.
    Option level: built from the option and the asking sentence only. The full scenario text is left
    out on purpose, because it floods the search with words that match unrelated pages."""
    qs = question_sentence(stem)
    qterms = key_terms(qs, 10)
    stem_terms = key_terms(stem, 14)
    if option:
        oterms = key_terms(option, 10)
        out = [option, " ".join(oterms), option + " " + " ".join(qterms[:5]), " ".join(qterms[:3] + oterms),
               qs + " " + option, " ".join(oterms[:4])]
        return _distinct(out, ask.MIN_PHRASINGS, qterms + oterms)
    out = [stem, qs, " ".join(qterms), " ".join(stem_terms[:6]), " ".join(stem_terms[-6:]), " ".join(qterms[:4])]
    return _distinct(out, ask.MIN_PHRASINGS, stem_terms)


def extra_packet(index, queries, top=3):
    """Markdown with the passages for extra searches the answerer asked for (full passage text)."""
    db = ask.open_index(index)
    verdict, hits = ask.run(db, [str(q) for q in queries if str(q).strip()], top=top)
    out = ["### Extra search: " + verdict.split(":")[0], "queries: " + " | ".join(str(q) for q in queries)]
    for h in hits[:top * 3]:
        c = compact(h)
        out.append("- %s [%s, lines %d-%d] page updated %s, %d%%" % (
            c["url"], c["heading"], c["lines"][0], c["lines"][1], c["updated"], 100 * c["coverage"]))
        out.append("  " + c["text"].replace("\n", "\n  "))
    return "\n".join(out) + "\n"


def nearest_lines(baselines, url, quote, n=3):
    """The page lines closest to a quote that failed the exact check, so a repair can copy real text."""
    import difflib
    path = check.page_path(baselines, url)
    if not path:
        return []
    lines, body_start = check.page_text(path)
    body = []
    for i in range(body_start, len(lines)):
        l = lines[i].strip()
        if i + 1 < len(lines) and check.C.is_separator(lines[i + 1]):
            continue  # a table header row holds the label words the model made up, never the claim
        if len(l.split()) >= 4 and l not in body:  # a table row can repeat many times on one page
            body.append(l)
    # Rank by how many of the quote's words a line holds. A table row rewritten as "Label: x; Label: y"
    # looks different as a string but holds all the same words, which a plain similarity ratio misses.
    qwords = {w for w in re.findall(r"[a-z0-9_/.\-]+", quote.lower()) if len(w) > 2}
    scored = []
    for l in body:
        words = set(re.findall(r"[a-z0-9_/.\-]+", l.lower()))
        contain = len(qwords & words) / len(qwords) if qwords else 0.0
        ratio = difflib.SequenceMatcher(None, quote.lower(), l.lower()).ratio()
        scored.append((max(contain, ratio), -len(l), l))
    scored.sort(reverse=True)
    return [l[:500] for s, _, l in scored[:n] if s >= 0.5]


def compact(hit):
    r = hit["row"]
    bcov, bn, bline, bsent = r["best"]
    return {"kind": hit["kind"], "coverage": hit["coverage"], "url": r["url"], "heading": r["heading_path"],
            "lines": [r["start_line"], r["end_line"]], "updated": r["learn_updated_at"][:10],
            "closest": bsent, "closest_line": bline, "text": r["text"]}


def prepare(qs, index, top=3):
    db = ask.open_index(index)
    meta = dict(db.execute("SELECT key, value FROM meta").fetchall())
    packets = []
    for q in qs:
        verdict, hits = ask.run(db, phrasings_for(q["stem"]), top=top)
        pk = {"id": q["id"], "type": q["type"], "select": q["select"], "stem": q["stem"],
              "stem_verdict": verdict, "stem_hits": [compact(h) for h in hits[:top * 3]], "options": {}}
        for letter, text in q["options"].items():
            v, hs = ask.run(db, phrasings_for(q["stem"], text), top=top)
            pk["options"][letter] = {"text": text, "verdict": v, "hits": [compact(h) for h in hs[:top * 2]]}
        packets.append(pk)
    return packets, meta.get("baseline_commit", "?")


def render_packets(packets, commit):
    out = ["# Evidence packets (private, do not commit)", "", "baseline commit %s" % commit[:8], "",
           "Read these passages. Answer only from them. Quote exactly. Unsure means not covered.", ""]
    for p in packets:
        out.append("## Q%s (%s, choose %s)" % (p["id"], p["type"], p["select"]))
        out.append(p["stem"])
        for l, o in p["options"].items():
            out.append("- %s: %s" % (l, o["text"]))
        out.append("")
        out.append("### Stem search: " + p["stem_verdict"].split(":")[0])
        for h in p["stem_hits"]:
            out.append("- %s [%s, lines %d-%d] page updated %s, %d%%" % (h["url"], h["heading"], h["lines"][0], h["lines"][1], h["updated"], 100 * h["coverage"]))
            out.append("  " + h["text"].replace("\n", "\n  "))
        for l, o in p["options"].items():
            out.append("")
            out.append("### Option %s search: %s" % (l, o["verdict"].split(":")[0]))
            for k, h in enumerate(o["hits"]):
                out.append("- %s [%s, lines %d-%d] %d%%" % (h["url"], h["heading"], h["lines"][0], h["lines"][1], 100 * h["coverage"]))
                if h["closest"]:
                    out.append("  >> " + h["closest"])
                if k < 2:  # the model can only quote what it can see, so the best two print whole
                    out.append("  " + h["text"].replace("\n", "\n  "))
        out.append("")
    return "\n".join(out)


def finalize(qs, answers, baselines):
    by_id = {a["id"]: a for a in answers}
    results = []
    for q in qs:
        a = by_id.get(q["id"])
        res = {"id": q["id"], "status": "NOT COVERED", "answer": [], "confidence": "", "evidence": [], "why": ""}
        results.append(res)
        if not a:
            res["why"] = "no answer given"
            continue
        if a.get("status") != "answered":
            res["why"] = a.get("why") or "answerer found no evidence"
            continue
        ans = [str(x).upper() for x in a.get("answer", [])]
        letters = {str(k).upper() for k in q["options"]}
        problems = []
        if any(x not in letters for x in ans):
            problems.append("answer uses an unknown option letter")
        if len(set(ans)) != len(ans):
            problems.append("answer repeats a letter")
        if len(ans) != q["select"]:
            problems.append("answer has %d choices, the question needs %d" % (len(ans), q["select"]))
        ev = []
        for e in a.get("evidence", []):
            r = check.check_one(baselines, e.get("url", ""), e.get("quote", ""))
            ev.append({"option": str(e.get("option", "")).upper(), "url": e.get("url", ""), "quote": e.get("quote", ""),
                       "ok": r["ok"], "lines": r["lines"], "reason": r["reason"]})
        for e in ev:
            if not e["ok"]:
                problems.append("quote for %s failed: %s" % (e["option"] or "?", e["reason"]))
        good = {e["option"] for e in ev if e["ok"]}
        need = set(ans) if q["type"] in ("multi", "order", "yesno") else set(ans[:1])
        miss = sorted(need - good)
        if miss:
            problems.append("no passing quote for %s" % ", ".join(miss))
        res["evidence"] = ev
        if problems:
            res["why"] = "; ".join(problems)
            continue
        res.update(status="ANSWERED", answer=ans, confidence=a.get("confidence", "medium"))
    return results


def render_final(qs, results):
    qmap = {q["id"]: q for q in qs}
    out = ["# Answers to type in (private, do not commit)", ""]
    for r in results:
        q = qmap[r["id"]]
        if r["status"] == "ANSWERED":
            sep = " then " if q["type"] == "order" else ", "
            out.append("Q%s: %s  (%s)" % (r["id"], sep.join(r["answer"]), r["confidence"]))
        else:
            out.append("Q%s: NOT COVERED  (%s)" % (r["id"], r["why"]))
    n = sum(1 for r in results if r["status"] == "ANSWERED")
    out += ["", "%d answered with passing quotes, %d not covered, 0 guessed." % (n, len(results) - n), "", "# Evidence", ""]
    for r in results:
        out.append("## Q%s: %s" % (r["id"], r["status"]))
        for e in r["evidence"]:
            mark = "PASS" if e["ok"] else "FAIL"
            out.append("- option %s %s %s%s" % (e["option"], mark, e["url"], " lines %d-%d" % tuple(e["lines"]) if e["lines"] else ""))
            out.append("  \"%s\"" % e["quote"])
        out.append("")
    return "\n".join(out)


def main(argv):
    if len(argv) < 2 or argv[1] not in ("prepare", "finalize"):
        print(__doc__)
        return 2
    cmd, rest = argv[1], argv[2:]
    if cmd == "prepare":
        if len(rest) < 2 or "--index" not in rest:
            print(__doc__)
            return 2
        top = int(rest[rest.index("--top") + 1]) if "--top" in rest else 3
        index = rest[rest.index("--index") + 1]
        guard_output(rest[1])
        packets, commit = prepare(load_questions(rest[0]), index, top)
        with open(os.path.join(rest[1], "packets.json"), "w", encoding="utf-8") as f:
            json.dump(packets, f, indent=1)
        with open(os.path.join(rest[1], "packets.md"), "w", encoding="utf-8") as f:
            f.write(render_packets(packets, commit))
        print("wrote %d packets to %s" % (len(packets), rest[1]))
        return 0
    if len(rest) < 4:
        print(__doc__)
        return 2
    guard_output(rest[3])
    qs = load_questions(rest[0])
    with open(rest[1], encoding="utf-8") as f:
        answers = json.load(f)
    results = finalize(qs, answers, rest[2])
    with open(os.path.join(rest[3], "final.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, indent=1)
    with open(os.path.join(rest[3], "final.md"), "w", encoding="utf-8") as f:
        f.write(render_final(qs, results))
    print(render_final(qs, results).split("# Evidence")[0])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
