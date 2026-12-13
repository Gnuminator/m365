#!/usr/bin/env python3
"""Re-cite knowledge records from a frozen docs pin to the fresh Learn baselines pin.

For every source that cites a frozen repo pin (entra-docs, memdocs, defender-docs and so on), this finds the
same sentences in the baseline file for the same Learn page (Gnuminator/m365-baselines), and adds a NEW source
that cites the baseline pin with the matching line range and a short exact quote. The old frozen source stays in
the record, because the record text refers to its file names and line numbers. The old source is history. Today live-check
still checks both sources; a later change to livecheck.py will ignore a frozen source once the record cites the
baselines for the same page.

Rules:
- A source is migrated only when every checkable sentence of the old passage is found in the baseline lines it
  points to. Otherwise the source is reported as drift (with the missing sentences) and nothing is written.
- A page is migrated as a whole: if any frozen source of the record on that page does not match, none of the
  sources on that page are migrated (verdict held), because live-check treats all frozen sources on a page as
  history once the record cites the baselines for it.
- Records are never reworded. Only a source is added.
- Default is a dry run. --apply writes the records.
- No network write. Frozen text is read with a plain GET from raw.githubusercontent.com (allow-listed repos only)
  and cached under --cache. The baselines are read from a local checkout given by --baselines, which must be at
  the commit of the pin given by --pin.

Python 3.9+, standard library only.
Example:
  python3 -I scripts/kb/migrate_to_baselines.py --pin m365-baselines-a419957d --baselines /path/to/m365-baselines \
      --cache /tmp/frozen --out /tmp/migrate-report.json content/kb/knowledge/some-record.json
"""
import argparse, json, os, re, subprocess, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import livecheck as L  # noqa: E402

FROZEN_REPOS = set(L.ALLOWED_REPOS) | {"Erfantls/defender-docs"}
QUOTE_MAX = 300
NEED_LONG, NEED_SHORT = 0.90, 0.80


def load_pins(pins_dir):
    pins = {}
    for fn in sorted(os.listdir(pins_dir)):
        if fn.endswith(".json"):
            d = json.load(open(os.path.join(pins_dir, fn), encoding="utf-8"))
            if d.get("id"):
                pins[d["id"]] = d
    return pins


def page_path(url):
    """Baseline file path for a Learn address, or None. https://learn.microsoft.com/en-us/x/y?view=z -> x/y.md"""
    p = urllib.parse.urlparse(str(url or ""))
    if p.netloc != "learn.microsoft.com":
        return None
    path = re.sub(r"^/[a-z]{2}-[a-z]{2}/", "/", p.path).strip("/")
    if not path or ".." in path.split("/") or not re.fullmatch(r"[A-Za-z0-9_./ -]+", path):
        return None
    return path + ".md"


def plain_path(path):
    """True for a relative path of plain characters with no .. part, the same test livecheck applies."""
    p = str(path or "")
    return bool(re.fullmatch(r"[A-Za-z0-9_./ -]+", p)) and not p.startswith("/") \
        and ".." not in p.split("/") and "" not in p.split("/")


class Frozen:
    """Frozen file text from a cache folder, fetched with a plain GET when missing."""

    def __init__(self, cache, delay=0.2, offline=False):
        self.cache, self.delay, self.offline, self.last = cache, delay, offline, 0.0

    def get(self, pin, path):
        # Record and pin text is data from a pull request: only a plain relative path may reach the file system.
        if not plain_path(path) or not re.fullmatch(r"[A-Za-z0-9._-]{1,120}", str(pin.get("id", ""))):
            return None
        key = os.path.join(self.cache, pin["id"], *path.split("/"))
        if os.path.exists(key):
            return open(key, encoding="utf-8", newline="").read().replace("\r\n", "\n")
        if self.offline:
            return None
        if pin.get("repo") not in FROZEN_REPOS:
            return None
        url = "%s/%s/%s/%s" % (L.RAW, pin["repo"], pin["commit"], urllib.parse.quote(path))
        wait = self.delay - (time.time() - self.last)
        if wait > 0:
            time.sleep(wait)
        self.last = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": L.UA}, method="GET")
            with urllib.request.urlopen(req, timeout=30) as r:
                text = r.read().decode("utf-8", "replace").replace("\r\n", "\n")
        except Exception:
            return None
        os.makedirs(os.path.dirname(key), exist_ok=True)
        open(key, "w", encoding="utf-8", newline="").write(text)
        return text


def line_grams(lines):
    return [L.ngrams(L.words(L.md_to_text(x))) for x in lines]


def find_chunk(chunk, grams):
    """(first line index, last line index) of the best match for one sentence, or None. A sentence may
    wrap over two neighbouring lines."""
    w = chunk.split()
    g = L.ngrams(w)
    if not g:
        return None
    need = NEED_LONG if len(w) >= 10 else NEED_SHORT
    best = None
    for i in range(len(grams)):  # one line first
        score = len(g & grams[i]) / len(g)
        if score >= need and (best is None or score > best[0]):
            best = (score, i, i)
            if score == 1.0:
                break
    if best is not None:
        return best[1], best[2]
    for i in range(len(grams) - 1):  # then a sentence wrapped over two neighbouring lines
        score = len(g & (grams[i] | grams[i + 1])) / len(g)
        if score >= need and (best is None or score > best[0]):
            best = (score, i, i + 1)
    return None if best is None else (best[1], best[2])


def cut_quote(line):
    """A short exact piece of the line: the line itself when short, else cut at a space before 300 characters."""
    s = line.strip()
    if len(s) > QUOTE_MAX:
        cut = s[:QUOTE_MAX]
        k = cut.rfind(" ")
        s = cut[:k].rstrip() if k > QUOTE_MAX // 2 else cut
    # The repository bans em and en dashes in files. Learn text has them, so the quote stops before the first one
    # (still an exact piece of the line), or is left out when too little remains.
    m = re.search("[" + chr(0x2013) + chr(0x2014) + "]", s)
    if m:
        s = s[:m.start()].rstrip()
        if len(s) < 30:
            return None
    return s


DASHES = "[" + chr(0x2013) + chr(0x2014) + "]"


def split_sentences(cs, hits, base_lines):
    """Split mode. Every sentence of the old passage was found on the baseline page, but not together in one
    line range. Returns one {lines, quote} per sentence, or None unless EVERY sentence can be given its own
    single line and its own exact quote that fully supports it (one line, 300 characters or fewer, no dash).
    A sentence that wraps over two lines, has no clean quote or is not fully inside its quote makes the whole
    passage stay as it is (None)."""
    out, seen = [], set()
    for c, (_, (a, b)) in zip(cs, hits):
        if a != b:
            return None
        cg = L.ngrams(c.split())
        need = NEED_LONG if len(c.split()) >= 10 else NEED_SHORT
        best = None
        for piece in re.split(r"(?<=[.!?])\s+", base_lines[a]):
            q = piece.strip()
            if not q:
                continue
            score = len(cg & L.ngrams(L.words(L.md_to_text(q)))) / len(cg) if cg else 0
            if score >= need and (best is None or score > best[0]):
                best = (score, q)
        if best is None:
            return None
        q = best[1]
        if len(q) > QUOTE_MAX or re.search(DASHES, q):
            return None
        cov, miss = L.compare_passage(c, L.md_to_text(q))
        if miss:
            return None
        if (a, q) not in seen:
            seen.add((a, q))
            out.append({"lines": str(a + 1), "quote": q})
    return out or None


def map_passage(passage, base_lines, grams, split=False):
    """Find the passage in the baseline. Returns dict with verdict migrate|drift|uncheckable."""
    text = L.md_to_text(passage)
    cs = L.chunks(text)
    if not cs:
        return {"verdict": "uncheckable", "note": "passage has no checkable sentences (tables or code only)"}
    hits, missing = [], []
    for c in cs:
        m = find_chunk(c, grams)
        if m is None:
            missing.append(c)
        else:
            hits.append((len(c), m))
    if missing:
        return {"verdict": "drift", "found": len(hits), "total": len(cs), "missing": missing[:12]}
    first = min(m[0] for _, m in hits)
    last = max(m[1] for _, m in hits)
    # Verify the way live-check will: every sentence is found in the cited baseline lines.
    cov, miss = L.compare_passage(text, "\n".join(base_lines[first:last + 1]))
    if split and len(cs) > 1:
        # Split mode: a passage with several sentences is only migrated as one source per sentence, each with its
        # own line and exact quote. Otherwise it stays as it is, so one short quote never stands for a whole passage.
        parts = split_sentences(cs, hits, base_lines)
        if parts:
            return {"verdict": "migrate", "lines": "%d-%d" % (first + 1, last + 1) if last > first else str(first + 1),
                    "split": parts, "sentences": len(cs)}
        return {"verdict": "drift", "found": len(cs), "total": len(cs), "missing": [],
                "note": "cannot give every sentence its own line and quote"}
    if miss:
        return {"verdict": "drift", "found": len(cs) - len(miss), "total": len(cs), "missing": miss[:12],
                "note": "sentences are spread over the page"}
    longest = max(hits, key=lambda h: h[0])[1][0]
    return {"verdict": "migrate", "lines": "%d-%d" % (first + 1, last + 1) if last > first else str(first + 1),
            "quote": cut_quote(base_lines[longest]), "sentences": len(cs)}


def migrate_record(rec, pins, new_pin, frozen, baselines_dir, cache_lines, split=False):
    """List of results, one per frozen source. Adds new sources to rec in place when migrating (rec is a copy)."""
    results, added = [], []
    # Baseline sources the record already has (page, file and lines). A frozen source whose passage maps to
    # one of these is already migrated. A passage that drifted is still reported as drift.
    have = {(L.norm_url(str(s.get("url") or "")), s.get("path"), s.get("lines")) for s in rec.get("sources", [])
            if isinstance(s, dict) and s.get("pin") == new_pin["id"]}
    # Split mode adds several sources on one line, one per quote, so it also compares the quote.
    have_q = {(L.norm_url(str(s.get("url") or "")), s.get("path"), s.get("lines"), s.get("quote")) for s in
              rec.get("sources", []) if isinstance(s, dict) and s.get("pin") == new_pin["id"]}
    trust = rec.get("trust") if isinstance(rec.get("trust"), dict) else {}
    verified = trust.get("label") not in (None, "unverified")
    for idx, s in enumerate(list(rec.get("sources", [])), 1):
        if not isinstance(s, dict):
            continue
        out = {"record": rec.get("id"), "n": idx, "pin": s.get("pin"), "path": s.get("path"), "lines": s.get("lines"),
               "url": s.get("url")}
        pin = pins.get(s.get("pin"))
        if not pin or pin.get("pinKind") == "live-capture" or not s.get("path") \
                or s.get("external") or pin.get("repo") == new_pin.get("repo"):
            continue
        if verified:
            out.update(verdict="verified-skip", note="record carries a verified label; its audit hash covers the sources, "
                       "so it needs a new audit and is left alone here")
            results.append(out)
            continue
        if not s.get("lines") or not s.get("url"):
            out.update(verdict="skipped", note="no lines or no url")
            results.append(out)
            continue
        bpath = page_path(s["url"])
        bfile = os.path.join(baselines_dir, *bpath.split("/")) if bpath else None
        if not bpath or not os.path.isfile(bfile):
            out.update(verdict="no-baseline", note="no baseline file for %s" % s["url"])
            results.append(out)
            continue
        text = frozen.get(pin, s["path"])
        if text is None:
            out.update(verdict="fetch-error", note="frozen file not readable")
            results.append(out)
            continue
        passage, _ = L.read_lines(text, s["lines"])
        if passage is None:
            out.update(verdict="baseline-error", note="bad line range in the old source")
            results.append(out)
            continue
        if bfile not in cache_lines:
            lines = open(bfile, encoding="utf-8").read().split("\n")
            cache_lines[bfile] = (lines, line_grams(lines))
        base_lines, grams = cache_lines[bfile]
        r = map_passage(passage, base_lines, grams, split)
        out.update(r)
        if r["verdict"] == "migrate" and r.get("split"):
            for part in r["split"]:
                key = (L.norm_url(s["url"]), bpath, part["lines"], part["quote"])
                if key in have_q:
                    continue
                have_q.add(key)
                new = {"pin": new_pin["id"], "path": bpath, "lines": part["lines"], "quote": part["quote"],
                       "url": s["url"], "changes": s.get("changes", "reworded")}
                added.append((idx, new))
        elif r["verdict"] == "migrate" and (L.norm_url(s["url"]), bpath, r["lines"]) in have:
            out.update(verdict="already", note="record already cites these baseline lines")
        elif r["verdict"] == "migrate":
            have.add((L.norm_url(s["url"]), bpath, r["lines"]))
            new = {"pin": new_pin["id"], "path": bpath, "lines": r["lines"]}
            if r.get("quote"):
                new["quote"] = r["quote"]
            new.update({"url": s["url"], "changes": s.get("changes", "reworded")})
            added.append((idx, new))
        results.append(out)
    # A page is migrated as a whole or not at all. Live-check treats every frozen source on a page as history once
    # the record cites the baselines for that page, so a drifted or unreadable source on the page would be hidden.
    held = {L.norm_url(str(r["url"])) for r in results
            if r.get("url") and r["verdict"] not in ("migrate", "already")}
    kept = []
    for idx, new in added:
        if L.norm_url(new["url"]) in held:
            for r in results:
                if r["n"] == idx and r["verdict"] == "migrate":
                    r["verdict"] = "held"
                    r["note"] = "another source of this record on the same page did not match, so the page is not migrated"
        else:
            kept.append(new)
    # New sources go after all old ones, which keeps the old numbering stable (record text refers to the old
    # sources by file and line, not by position).
    for new in kept:
        rec["sources"].append(new)
    return results, bool(kept)


def append_sources_text(raw, new_sources):
    """Add sources to the top-level "sources" array of a record by editing its text, so nothing else in the
    file changes (records use mixed compact and spread arrays). Returns the new text."""
    m = re.search(r'(?m)^( *)"sources": \[', raw)
    if not m:
        raise ValueError("no top-level sources array")
    start = m.end() - 1
    depth, i, in_str, esc = 0, start, False, False
    while i < len(raw):
        ch = raw[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
        elif ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                break
        i += 1
    end = i
    body = raw[start + 1:end]
    base_indent = len(m.group(1))
    item_indent = " " * (base_indent + 2)
    compact = "\n" not in body.strip()  # all items on one line
    last_line = [x for x in body.split("\n") if x.strip()][-1] if body.strip() else ""
    one_line_items = bool(last_line.strip().startswith("{") and last_line.strip().rstrip(",").endswith("}"))
    pieces = []
    for s in new_sources:
        if one_line_items or compact:
            pieces.append(item_indent + json.dumps(s, ensure_ascii=False))
        else:
            txt = json.dumps(s, indent=2, ensure_ascii=False).split("\n")
            pieces.append("\n".join(item_indent + x for x in txt))
    head = body.rstrip()
    tail = body[len(head):]
    return raw[:start + 1] + head + ",\n" + ",\n".join(pieces) + tail + raw[end:]


def git_head(path):
    try:
        return subprocess.run(["git", "-C", path, "rev-parse", "HEAD"], capture_output=True, text=True,
                              check=True).stdout.strip()
    except Exception:
        return None


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("records", nargs="+", help="knowledge record files")
    ap.add_argument("--pins", default="content/kb/pins")
    ap.add_argument("--pin", required=True, help="id of the baselines pin to cite")
    ap.add_argument("--baselines", required=True, help="checkout of m365-baselines at the pin commit")
    ap.add_argument("--cache", required=True, help="folder for frozen file text")
    ap.add_argument("--out", help="write the report as JSON here")
    ap.add_argument("--apply", action="store_true", help="write the records (default is a dry run)")
    ap.add_argument("--split", action="store_true",
                    help="when every sentence is on the page but not together in one line range, add one source per "
                         "sentence (own line, own exact quote); a passage that cannot be split cleanly stays as it is")
    ap.add_argument("--offline", action="store_true", help="use only the cache, no network")
    ap.add_argument("--skip-head-check", action="store_true", help="tests only")
    a = ap.parse_args(argv)
    pins = load_pins(a.pins)
    new_pin = pins.get(a.pin)
    if not new_pin or new_pin.get("repo") != L.BASELINES_REPO:
        sys.exit("--pin must be a pin of %s" % L.BASELINES_REPO)
    if not a.skip_head_check and git_head(a.baselines) != new_pin.get("commit"):
        sys.exit("the baselines checkout is not at the pin commit %s" % new_pin.get("commit"))
    frozen = Frozen(a.cache, offline=a.offline)
    cache_lines, report, changed = {}, [], 0
    for f in a.records:
        raw = open(f, encoding="utf-8", newline="").read()
        rec = json.loads(raw)
        if rec.get("type") != "knowledge":
            continue
        before = len(rec.get("sources", []))
        res, did = migrate_record(rec, pins, new_pin, frozen, a.baselines, cache_lines, a.split)
        report.extend(res)
        if did and a.apply:
            new_text = append_sources_text(raw, rec["sources"][before:])
            check = json.loads(new_text)
            if check != rec:
                sys.exit("internal error: text edit of %s did not give the expected record" % f)
            with open(f, "w", encoding="utf-8", newline="") as fh:
                fh.write(new_text)
            changed += 1
    counts = {}
    for r in report:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    summary = {"sources": len(report), "verdicts": counts, "recordsWritten": changed, "applied": a.apply}
    print(json.dumps(summary))
    if a.out:
        json.dump({"summary": summary, "sources": report}, open(a.out, "w", encoding="utf-8"), indent=1)


if __name__ == "__main__":
    main()
