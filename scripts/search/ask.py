"""Search the index and return cited passages. No AI.

Usage:
  python3 -I scripts/search/ask.py INDEX.sqlite "question or phrasing" ["another phrasing" ...]
         [--product intune] [--kind prose,table,...] [--top 3] [--json]

Each argument after the index is one phrasing of the same question. Hits are grouped by kind
(prose, callout, table, row, code, heading). A zero hit in one kind proves nothing about the
others, so all kinds are always searched.

The answer rules are printed with every result and enforced in the verdict line:
  - "not covered" is only allowed after at least 5 phrasings AND no passage in any kind that holds
    half or more of the question's content words.
  - a strong hit holds at least 75 percent of the question's content words; 50 to 75 percent is
    "possible" and must be read before deciding.
  - when strong hits come from more than one page, all are shown with their dates.
"""
import json
import os
import re
import sqlite3
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

KINDS = ("prose", "callout", "table", "row", "code", "heading")
MIN_PHRASINGS = 5
STRONG = 0.75
POSSIBLE = 0.5
STOP = set("""a an and are as at be but by can do does for from how i if in into is it its of on or so that the their
then there these they this to was we what when where which who why will with you your should would could about""".split())
BM25_WEIGHTS = (6.0, 3.0, 1.0)  # page title, heading path, body


def terms(q):
    toks = re.findall(r"(?<![A-Za-z0-9_])-{0,2}[A-Za-z0-9_][A-Za-z0-9_.\-]*", q)
    out = []
    for t in toks:
        t = t.rstrip(".-")  # a leading -- stays: --flag is one token in the code layer
        if t and t.lower() not in STOP and t.lower() not in out:
            out.append(t.lower())
    return out


def fts_query(ts, kind):
    """OR of quoted terms. Quoting keeps FTS5 syntax characters in a term from acting as operators."""
    parts = ['"%s"' % t.replace('"', '""') for t in ts]
    return " OR ".join(parts)


def open_index(path):
    if not os.path.exists(path):
        raise SystemExit("no index at %s: build it first with build.py" % path)
    db = sqlite3.connect("file:%s?mode=ro" % path, uri=True)
    db.row_factory = sqlite3.Row
    return db


def products(db):
    return [r[0] for r in db.execute("SELECT DISTINCT product FROM pages")]


def coverage(ts, text):
    """Fraction of query terms found in the passage (whole word, stemmed by simple prefix)."""
    if not ts:
        return 0.0, 0
    low = C.norm_text(text)
    hit = 0
    for t in ts:
        stem = re.sub(r"(ing|ed|es|s)$", "", t) if len(t) > 5 else t
        if re.search(r"(?<![a-z0-9_])" + re.escape(stem), low):
            hit += 1
    return hit / len(ts), hit


def search(db, phrasing, kinds, product, top):
    ts = terms(phrasing)
    named = [p for p in products(db) if p in ts or p.replace("-", "") in ts]
    use_product = product or (named[0] if named else None)
    results = {}
    if not ts:
        return ts, results
    for kind in kinds:
        q = fts_query(ts, kind)
        sql = ("SELECT p.id, p.kind, p.heading_path, p.start_line, p.end_line, p.text, g.url, g.title, g.product, "
               "g.learn_updated_at, g.read_on, g.preview_title, g.preview_mentions, "
               "bm25(fts_%s, %s, %s, %s) AS score FROM fts_%s f JOIN passages p ON p.id = f.rowid "
               "JOIN pages g ON g.id = p.page_id WHERE fts_%s MATCH ? ORDER BY score LIMIT ?" %
               ((kind,) + tuple(str(w) for w in BM25_WEIGHTS) + (kind, kind)))
        try:
            rows = db.execute(sql, (q, top * 6)).fetchall()
        except sqlite3.OperationalError:
            rows = []
        hits = []
        for r in rows:
            cov, nmatch = coverage(ts, r["heading_path"] + " " + r["text"])
            if nmatch < 2 and len(ts) > 1:
                cov = min(cov, 0.49)  # one shared word is never evidence on its own
            score = r["score"]
            if use_product and r["product"] == use_product:
                score *= 1.3  # scores are negative, so this ranks product matches higher
            hits.append((score, cov, r))
        hits.sort(key=lambda x: (-(x[1] >= STRONG), x[0]))
        results[kind] = hits[:top]
    return ts, results


def window(text, ts, limit=220):
    """Passage text, cut on a line boundary near the first matched term when it is long."""
    ws = text.split()
    if len(ws) <= limit:
        return text
    lines = text.split("\n")
    low = [C.norm_text(l) for l in lines]
    first = 0
    for i, l in enumerate(low):
        if any(t in l for t in ts):
            first = i
            break
    out, n = [], 0
    for l in lines[max(0, first - 1):]:
        n += len(l.split())
        if n > limit and out:
            break
        out.append(l)
    return "\n".join(out)


def cite(r):
    return "%s  [%s, lines %d-%d]" % (r["url"], r["heading_path"], r["start_line"], r["end_line"])


def run(db, phrasings, kinds=KINDS, product=None, top=5):
    all_hits = {}
    strong_pages = {}
    best = {}
    for ph in phrasings:
        ts, res = search(db, ph, kinds, product, top)
        for kind, hits in res.items():
            for score, cov, r in hits:
                key = r["id"]
                if key not in all_hits or cov > all_hits[key]["coverage"]:
                    all_hits[key] = {"kind": kind, "coverage": round(cov, 2), "score": score, "row": dict(r),
                                     "terms": ts}
    for h in all_hits.values():
        if h["coverage"] >= STRONG:
            strong_pages.setdefault(h["row"]["url"], h)
    ordered = sorted(all_hits.values(), key=lambda h: (-(h["coverage"] >= STRONG), h["score"]))
    if strong_pages:
        verdict = "FOUND: %d strong passages on %d page(s)" % (
            sum(1 for h in all_hits.values() if h["coverage"] >= STRONG), len(strong_pages))
        if len(strong_pages) > 1:
            verdict += ". SEVERAL PAGES: compare their dates and wording before answering, show both when they differ"
    elif any(h["coverage"] >= POSSIBLE for h in all_hits.values()):
        # Long natural questions carry filler words, so a passage that holds half or more of the
        # content words may still be the answer. Never call that "not covered".
        verdict = ("POSSIBLE: no strong passage, but %d passages hold at least %d percent of the question words. "
                   "Read them before deciding" % (sum(1 for h in all_hits.values() if h["coverage"] >= POSSIBLE),
                                                   int(100 * POSSIBLE)))
    elif len(phrasings) < MIN_PHRASINGS:
        verdict = ("INCONCLUSIVE: no strong passage yet, and only %d phrasing(s). Try at least %d different "
                   "phrasings before saying not covered" % (len(phrasings), MIN_PHRASINGS))
    else:
        verdict = "NOT COVERED by these pages: %d phrasings, all layers, no strong passage" % len(phrasings)
    return verdict, ordered


def render(verdict, hits, db, top):
    meta = dict(db.execute("SELECT key, value FROM meta").fetchall())
    out = ["index: %s pages, baseline commit %s" % (meta.get("pages"), meta.get("baseline_commit", "?")[:8]),
           "verdict: " + verdict,
           "rules: answer only from these passages; quote verbatim and run every quote through check.py; "
           "state the page date and preview status; say not covered only when the verdict says so", ""]
    by_kind = {}
    for h in hits:
        by_kind.setdefault(h["kind"], []).append(h)
    for kind in KINDS:
        hs = by_kind.get(kind, [])[:top]
        out.append("== %s (%d)" % (kind, len(hs)))
        for h in hs:
            r = h["row"]
            flag = ""
            if r["preview_title"]:
                flag = " PREVIEW"
            elif r["preview_mentions"]:
                flag = " mentions preview (%d)" % r["preview_mentions"]
            out.append("- %s | coverage %.0f%% | page updated %s, read %s%s" % (
                cite(r), 100 * h["coverage"], r["learn_updated_at"][:10], r["read_on"], flag))
            out.append("  " + window(r["text"], h["terms"]).replace("\n", "\n  "))
        out.append("")
    return "\n".join(out)


def main(argv):
    args = argv[1:]
    if len(args) < 2:
        print(__doc__)
        return 2
    product, kinds, top, as_json = None, KINDS, 3, False
    pos = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == "--product":
            product = args[i + 1]
            i += 2
        elif a == "--kind":
            kinds = tuple(args[i + 1].split(","))
            i += 2
        elif a == "--top":
            top = int(args[i + 1])
            i += 2
        elif a == "--json":
            as_json = True
            i += 1
        else:
            pos.append(a)
            i += 1
    db = open_index(pos[0])
    verdict, hits = run(db, pos[1:], kinds, product, top)
    if as_json:
        print(json.dumps({"verdict": verdict, "hits": [
            {"kind": h["kind"], "coverage": h["coverage"], "url": h["row"]["url"],
             "heading_path": h["row"]["heading_path"], "lines": [h["row"]["start_line"], h["row"]["end_line"]],
             "updated": h["row"]["learn_updated_at"], "text": h["row"]["text"]} for h in hits[:top * len(kinds)]]},
            indent=1))
    else:
        print(render(verdict, hits, db, top))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
