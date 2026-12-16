"""Exact-quote checker. A quote passes only if it is a contiguous piece of one baseline page.

Usage:
  python3 -I scripts/search/check.py BASELINES_DIR --url URL --quote "text"
  python3 -I scripts/search/check.py BASELINES_DIR --file quotes.json
      quotes.json is a list of {"url": "...", "quote": "..."}

Rules, all enforced here and not left to instructions:
  - The page must exist in the baselines (url or path).
  - The quote is compared after the live-check folding (markdown marks, quote and dash styles,
    case and white space). Words are never added, dropped or reordered.
  - A quote with an ellipsis or a bracketed gap is rejected: that is a splice by construction.
  - A quote under 4 words is rejected as too short to prove anything.
  - A quote whose sentences each exist on the page but not next to each other is reported as
    SPLICED, with the line ranges, so the writer can quote one passage or the other.
Exit code 0 only when every quote passes.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

MIN_WORDS = 4
WORDCHAR = re.compile(r"[a-z0-9_]")
ELLIPSIS =re.compile(r"\.\.\.|…|\[\s*(\.\.\.|…)?\s*\]")


def page_path(root, url):
    u = C.livecheck().norm_url(url) if url.startswith("http") else url
    if u.startswith("http"):
        rel = u.split("learn.microsoft.com/", 1)[1] + ".md"
    else:
        rel = u if u.endswith(".md") else u + ".md"
    p = os.path.realpath(os.path.join(root, rel))
    base = os.path.realpath(root) + os.sep
    if not p.startswith(base):  # never read outside the baselines checkout
        return None
    return p if os.path.isfile(p) else None


def page_text(path):
    header, lines, body_start = C.read_page(path)
    return lines, body_start


def locate(lines, body_start, folded_quote):
    """Return (first, last) 1 based file lines of a window that holds the quote, or None.

    The page is folded as one string, so a quote may start and end in the middle of a line
    and may run across lines. Line ranges come from folding each line separately and
    tracking offsets.
    """
    offsets = []
    parts = []
    pos = 0
    for i in range(body_start, len(lines)):
        t = C.plain(lines[i])
        if not t:
            continue
        offsets.append((pos, pos + len(t), i + 1))
        parts.append(t)
        pos += len(t) + 1
    hay = " ".join(parts)
    at = -1
    start = 0
    while True:
        i = hay.find(folded_quote, start)
        if i < 0:
            return None
        j = i + len(folded_quote)
        # Both ends must sit on a word edge, or "up to 1" would pass for "up to 15".
        before_ok = i == 0 or not WORDCHAR.match(hay[i - 1]) or not WORDCHAR.match(folded_quote[0])
        after_ok = j >= len(hay) or not WORDCHAR.match(hay[j]) or not WORDCHAR.match(folded_quote[-1])
        if before_ok and after_ok:
            at = i
            break
        start = i + 1
    end = at + len(folded_quote) - 1
    first = last = None
    for a, b, ln in offsets:
        if first is None and a <= at <= b:
            first = ln
        if a <= end <= b:
            last = ln
            break
    return (first, last or first)


def sentences(q):
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9*`\[(])", q.strip())
    return [p for p in parts if p.strip()]


_PATHS = {}


def saved_paths(root):
    """Relative paths of every saved page (cached per run)."""
    if root not in _PATHS:
        out = []
        for dp, dn, fn in os.walk(root):
            dn[:] = [d for d in dn if not d.startswith(".") and d not in ("_lists", "_state", "scripts", "tests")]
            for f in fn:
                if f.endswith(".md") and dp != root:
                    out.append(os.path.relpath(os.path.join(dp, f), root).replace(os.sep, "/"))
        _PATHS[root] = out
    return _PATHS[root]


def check_one(root, url, quote):
    res = {"url": url, "ok": False, "reason": "", "lines": None}
    path = page_path(root, url)
    if not path:
        res["reason"] = "PAGE NOT FOUND in the baselines"
        moved = C.moved_candidates(saved_paths(root), url)
        if moved:
            res["reason"] += ". Learn may have moved it. Possible saved pages (a guess, read before using): " + \
                ", ".join(moved)
        return res
    if ELLIPSIS.search(quote):
        res["reason"] = "REJECTED: quote has an ellipsis or bracketed gap. Quote one unbroken passage"
        return res
    folded = C.plain(quote)
    if len(folded.split()) < MIN_WORDS:
        res["reason"] = "REJECTED: quote is shorter than %d words" % MIN_WORDS
        return res
    lines, body_start = page_text(path)
    loc = locate(lines, body_start, folded)
    if loc:
        res.update(ok=True, reason="exact", lines=list(loc))
        return res
    sents = sentences(quote)
    if len(sents) > 1:
        found = [locate(lines, body_start, C.plain(s)) for s in sents if len(C.plain(s).split()) >= 2]
        if found and all(found):
            res["reason"] = ("SPLICED: every sentence is on the page but not next to each other (lines %s). "
                             "Quote one passage, or quote each sentence on its own" %
                             ", ".join("%d-%d" % f for f in found))
            return res
    res["reason"] = "NOT FOUND: this text is not on the page (words changed, added or reordered)"
    return res


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    root = argv[1]
    items = []
    if "--file" in argv:
        with open(argv[argv.index("--file") + 1], encoding="utf-8") as f:
            items = json.load(f)
    else:
        if "--url" not in argv or "--quote" not in argv:
            print(__doc__)
            return 2
        items = [{"url": argv[argv.index("--url") + 1], "quote": argv[argv.index("--quote") + 1]}]
    bad = 0
    for it in items:
        r = check_one(root, it.get("url", ""), it.get("quote", ""))
        mark = "PASS" if r["ok"] else "FAIL"
        extra = " lines %d-%d" % tuple(r["lines"]) if r["lines"] else ""
        print("%s  %s%s  (%s)" % (mark, r["url"], extra, r["reason"]))
        if not r["ok"]:
            bad += 1
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
