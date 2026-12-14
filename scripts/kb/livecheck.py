#!/usr/bin/env python3
"""Live Learn page check for knowledge records. Read only.

For every source of every record given:
  1. read the cited lines of the frozen file (the baseline), fetched from the pinned
     commit on raw.githubusercontent.com (or from --fixtures in tests),
  2. fetch the live Learn page (plain GET),
  3. compare the cited passage and the ms.date of the frozen file with the live page.

The script cannot judge meaning, so it stops at "changed". A person or an independent
session reads the diff text and decides whether the record is still true.

Per-source verdicts:
  unchanged        same ms.date (when both exist) and the cited text is found live
  changed          ms.date differs, or the cited text is not (fully) found live
  page-gone        HTTP 404 or 410
  moved            the live page redirected to a different page
  fetch-error      network error, 403, 429, 5xx after retries (try again; not a verdict)
  baseline-error   frozen file or line range missing (a record or pin problem)
  skipped-capture  the pin is a live capture whose text is private; cannot be checked here
  superseded       a frozen source on a page the same record also cites from the fresh baselines pin; it is
                   history and is not fetched or counted (the baseline source is checked instead)

Safety: only HTTP GET to learn.microsoft.com and raw.githubusercontent.com. No token, no
secret, no write anywhere except --out. Record content is data: it is never executed, and
anything printed as a workflow command is escaped first.

Python 3.9+, standard library only.
Example:
  python3 -I scripts/kb/livecheck.py --pins content/kb/pins --out out content/kb/knowledge/x.json
"""
import argparse, difflib, hashlib, html, json, os, re, sys, time
import urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser

LEARN = "https://learn.microsoft.com"
RAW = "https://raw.githubusercontent.com"
UA = "m365-kb-livecheck/1.0 (read-only; plain GET; +https://github.com/Gnuminator/m365)"

PREFIX_MAP = {
    "intune/": "/intune/", "autopilot/": "/autopilot/",
    "defender-endpoint/": "/defender-endpoint/", "defender-xdr/": "/defender-xdr/",
    "defender-office-365/": "/defender-office-365/", "docs/": "/entra/",
}
ATTENTION = {"changed", "page-gone", "moved", "baseline-error", "fetch-error"}
RANK = {"page-gone": 6, "moved": 5, "changed": 4, "baseline-error": 4, "fetch-error": 3,
        "skipped-capture": 1, "unchanged": 0, "superseded": 0}


def derive_url(path):
    if "/includes/" in path or path.startswith("includes/"):
        return None
    for pre, live in PREFIX_MAP.items():
        if path.startswith(pre):
            rest = re.sub(r"\.(md|yml|yaml)$", "", path[len(pre):])
            rest = re.sub(r"(^|/)index$", "", rest)
            return LEARN + live + rest
    return None


def norm_url(u):
    u = u.split("#")[0].split("?")[0].rstrip("/")
    u = re.sub(r"/index$", "", u)
    u = re.sub(r"(learn\.microsoft\.com)/[a-z]{2}-[a-z]{2}/", r"\1/", u)
    return u.lower()


def norm_text(s):
    s = html.unescape(s)
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    s = s.replace(" ", " ").replace(chr(0x2013), "-").replace(chr(0x2014), "-")
    return re.sub(r"\s+", " ", s).strip().lower()


def md_to_text(md):
    md = re.sub(r"(?m)^\s*\[!INCLUDE[^\n]*\]\s*$", " ", md)
    # Inside code the live page shows <UPN> as the visible word UPN, so angle brackets there are not
    # HTML tags to drop. Real tags outside code are still removed further down.
    md = re.sub(r"(?ms)^[ \t]*```[^\n]*\n(.*?)^[ \t]*```",
                lambda m: m.group(1).replace("<", " ").replace(">", " "), md)
    md = re.sub(r"`([^`\n]+)`", lambda m: m.group(1).replace("<", " ").replace(">", " "), md)
    md = re.sub(r":::image\b[^\n]*?:::", " ", md)                   # inline icons in tables
    md = re.sub(r"(?<![\w:]):[a-z][a-z0-9_]*:(?![\w:])", " ", md)  # emoji shortcodes such as :x: and :white_check_mark:
    md = re.sub(r"(?m)^\s*:::[^\n]*$", " ", md)
    md = re.sub(r"(?m)^\s*>?\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*", " ", md)
    md = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", md)
    md = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", md)
    md = re.sub(r"(?m)^\s{0,3}#{1,6}\s*", "", md)
    md = re.sub(r"(?m)^\s*>\s?", "", md)
    md = re.sub(r"(?m)^\s*(\d+\.|[-*+])\s+", "", md)
    # Emphasis marks and code ticks go. An underscore inside a name such as jwt_key_type is part of the
    # text the live page shows, so only underscores at a word edge (emphasis) are removed.
    md = re.sub(r"[*`]{1,3}", "", md)
    md = re.sub(r"(?<![A-Za-z0-9])_{1,3}|_{1,3}(?![A-Za-z0-9])", "", md)
    md = re.sub(r"<[^>]+>", " ", md)
    md = re.sub(r"(?m)^\s*\|?[-: |]{3,}\|?\s*$", " ", md)
    return md.replace("|", " ")


def front_matter_date(md):
    m = re.match(r"---\n(.*?)\n---", md, re.S)
    if m:
        d = re.search(r"(?m)^ms\.date:\s*['\"]?([^'\"\n]+)", m.group(1))
        if d:
            return d.group(1).strip()
    return None


def norm_date(d):
    if not d:
        return None
    d = d.strip()
    m = re.match(r"(\d{1,2})/(\d{1,2})/(\d{4})", d)
    if m:
        return "%s-%02d-%02d" % (m.group(3), int(m.group(1)), int(m.group(2)))
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", d)
    return m.group(0) if m else d


class PageText(HTMLParser):
    SKIP = {"script", "style", "noscript", "nav", "header", "footer", "svg"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self.meta, self._skip = [], {}, 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and a.get("name"):
            self.meta[a["name"].lower()] = a.get("content", "")
        if tag in self.SKIP:
            self._skip += 1

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def parse_page(raw_html):
    p = PageText()
    p.feed(raw_html)
    return " ".join(p.parts), norm_date(p.meta.get("ms.date"))


def words(s):
    return re.findall(r"[a-z0-9]+", norm_text(s))


MIN_WORDS = 6


def chunks(text, minwords=MIN_WORDS):
    out = []
    for piece in re.split(r"(?<=[.!?])\s+|\n+", text):
        w = words(piece)
        if len(w) >= minwords:
            out.append(" ".join(w))
    return out


def ngrams(ws, n=5):
    return {" ".join(ws[i:i + n]) for i in range(max(0, len(ws) - n + 1))}


def compare_passage(frozen_text, live_text):
    """(coverage 0..1 or None, missing chunks). A chunk is present when 90 percent
    of its 5-word groups are on the live page (half for sentences under 10 words)."""
    live_grams = ngrams(words(live_text))
    cs = chunks(frozen_text)
    if not cs:
        return None, []
    missing = []
    for c in cs:
        w = c.split()
        g = ngrams(w)
        need = 0.5 if len(w) < 10 else 0.90
        if len(g & live_grams) / len(g) < need:
            missing.append(c)
    return 1 - len(missing) / len(cs), missing


def nearest_live(missing, live_text):
    sents = [" ".join(words(s)) for s in re.split(r"(?<=[.!?])\s+", live_text) if len(words(s)) >= MIN_WORDS]
    return {m: difflib.get_close_matches(m, sents, n=1, cutoff=0.55) for m in missing[:12]}


class Http:
    """Plain GET with pacing, retries and a stop after too many failures in a row."""

    def __init__(self, delay, fixtures=None, retries=2, timeout=30, max_strikes=6):
        self.delay, self.fixtures, self.retries, self.timeout = delay, fixtures, retries, timeout
        self.cache, self.last, self.strikes, self.max_strikes = {}, 0.0, 0, max_strikes

    def get(self, url):
        if url in self.cache:
            return self.cache[url]
        res = self._get(url)
        self.cache[url] = res
        return res

    def _fixture(self, url):
        name = hashlib.sha1(norm_url(url).encode()).hexdigest()[:12]
        fp = os.path.join(self.fixtures, name)
        if os.path.exists(fp):
            return (200, url, open(fp, encoding="utf-8").read(), None)
        if os.path.exists(fp + ".gone"):
            return (404, url, "", None)
        return (0, url, "", "no fixture")

    def _get(self, url):
        if self.fixtures:
            return self._fixture(url)
        if self.strikes >= self.max_strikes:
            return (0, url, "", "stopped: %d failures in a row, not hammering the server" % self.strikes)
        res = (0, url, "", "not fetched")
        for attempt in range(self.retries + 1):
            wait = self.delay - (time.time() - self.last)
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,text/plain"}, method="GET")
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    res = (r.status, r.geturl(), r.read().decode("utf-8", "replace"), None)
                    self.strikes = 0
                    return res
            except urllib.error.HTTPError as e:
                res = (e.code, url, "", str(e))
                if e.code in (404, 410):
                    self.strikes = 0
                    return res
                time.sleep(5 * (attempt + 1))
            except Exception as e:
                res = (0, url, "", repr(e))
                time.sleep(5 * (attempt + 1))
        self.strikes += 1
        return res


def load_pins(pins_dir):
    pins = {}
    for fn in sorted(os.listdir(pins_dir)):
        if fn.endswith(".json"):
            d = json.load(open(os.path.join(pins_dir, fn), encoding="utf-8"))
            if d.get("id"):
                pins[d["id"]] = d
    return pins


def read_lines(text, spec):
    lines = text.split("\n")
    parts = [p.strip() for p in str(spec or "").split(",") if p.strip()]
    if not parts:
        return None, lines
    out = []
    for p in parts:
        m = re.match(r"(\d+)(?:-(\d+))?$", p)
        if not m:
            return None, lines
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        if a < 1 or b > len(lines) or a > b:
            return None, lines
        out.append("\n".join(lines[a - 1:b]))
    return "\n".join(out), lines


ALLOWED_REPOS = {"MicrosoftDocs/azure-docs", "MicrosoftDocs/azure-docs-cli", "MicrosoftDocs/azure-docs-powershell",
                 "MicrosoftDocs/entra-docs", "MicrosoftDocs/powershell-docs", "MicrosoftDocs/windowsserverdocs",
                 "merill/memdocs", "Gnuminator/m365-baselines",
                 "microsoftgraph/microsoft-graph-devx-content", "microsoftgraph/msgraph-metadata"}
BASELINES_REPO = "Gnuminator/m365-baselines"
ID_OK = re.compile(r"[A-Za-z0-9._-]{1,120}")


def safe(v):
    """Printable ASCII only. Record and pin text comes from a pull request, so nothing with a newline
    or control character may reach the log, where a line starting with :: is a workflow command."""
    return re.sub(r"[^\x20-\x7e]", "?", str(v if v is not None else ""))


def check_source(rec_id, idx, src, pins, http_raw, http_live, outdir):
    """One source, with every text value in the result cleaned by safe()."""
    if not isinstance(src, dict):
        return {"record": safe(rec_id), "n": idx, "pin": "", "path": "", "lines": "", "liveUrl": "",
                "verdict": "baseline-error", "note": "source is not an object"}
    if not ID_OK.fullmatch(str(rec_id)):
        return {"record": safe(rec_id)[:60], "n": idx, "pin": safe(src.get("pin")), "path": safe(src.get("path")),
                "lines": safe(src.get("lines")), "liveUrl": "", "verdict": "baseline-error",
                "note": "record id must be letters, digits, dot, dash or underscore"}
    res = _check_source(rec_id, idx, src, pins, http_raw, http_live, outdir)
    return {k: (safe(v) if isinstance(v, str) else v) for k, v in res.items()}


def _check_source(rec_id, idx, src, pins, http_raw, http_live, outdir):
    src = {k: safe(v) for k, v in src.items()}
    out = {"record": rec_id, "n": idx, "pin": src.get("pin"), "path": src.get("path"), "lines": src.get("lines"),
           "liveUrl": src.get("url", "")}
    pin = pins.get(src.get("pin"))
    if not pin:
        out.update(verdict="baseline-error", note="pin not found in pins folder")
        return out
    if pin.get("pinKind") == "live-capture":
        out.update(verdict="skipped-capture", note="baseline text is private, check on a trusted machine")
        return out
    derived = derive_url(src["path"])
    if pin.get("repo") == BASELINES_REPO:
        # Baseline files mirror the Learn address: <service>/<page>.md is learn.microsoft.com/<service>/<page>.
        derived = None if "/includes/" in src["path"] else LEARN + "/" + re.sub(r"\.md$", "", src["path"])
    if derived and out["liveUrl"] and norm_url(derived) != norm_url(out["liveUrl"]):
        out["urlNote"] = "record url and path-derived url differ: " + derived
    if not out["liveUrl"]:
        out["liveUrl"] = derived or ""
    if not out["liveUrl"]:
        out.update(verdict="baseline-error", note="no url")
        return out
    out["isInclude"] = "/includes/" in src["path"] or src["path"].startswith("includes/")

    # Record and pin text comes from a pull request, so it is checked before it becomes part of a request.
    if not out["liveUrl"].startswith(LEARN + "/"):
        out.update(verdict="baseline-error", note="url is not on learn.microsoft.com")
        return out
    if pin.get("repo") not in ALLOWED_REPOS:
        out.update(verdict="baseline-error", note="pin repo is not on the allow-list in livecheck.py")
        return out
    if not (re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", str(pin.get("repo", "")))
            and re.fullmatch(r"[0-9a-f]{40}", str(pin.get("commit", "")))
            and re.fullmatch(r"[A-Za-z0-9_./ -]+", src["path"])
            and ".." not in src["path"].split("/") and not src["path"].startswith("/")):
        out.update(verdict="baseline-error", note="pin repo, commit or path is not a plain value")
        return out

    raw_url = "%s/%s/%s/%s" % (RAW, pin.get("repo", ""), pin.get("commit", ""),
                               urllib.parse.quote(src["path"]))
    st, _, body, err = http_raw.get(raw_url)
    if st != 200:
        out.update(verdict="baseline-error" if st == 404 else "fetch-error", note="baseline fetch %s %s" % (st, err))
        return out
    passage, all_lines = read_lines(body, src.get("lines"))
    if passage is None:
        out.update(verdict="baseline-error", note="bad line range %s (file has %d lines)" % (src.get("lines"), len(all_lines)))
        return out
    out["frozenMsDate"] = norm_date(front_matter_date(body))

    status, final, page, err = http_live.get(out["liveUrl"])
    out["httpStatus"] = status
    if status in (404, 410):
        out["verdict"] = "page-gone"
        return out
    if status != 200:
        out.update(verdict="fetch-error", note=err)
        return out
    if norm_url(final) != norm_url(out["liveUrl"]):
        out.update(verdict="moved", finalUrl=final)
        return out
    live_text, live_date = parse_page(page)
    out["liveMsDate"] = live_date
    cov, missing = compare_passage(md_to_text(passage), live_text)
    out["coverage"] = None if cov is None else round(cov, 3)
    date_usable = bool(not out["isInclude"] and out["frozenMsDate"] and live_date)
    date_same = (live_date == out["frozenMsDate"]) if date_usable else True
    if cov is None:
        out["verdict"] = "unchanged" if date_same else "changed"
        out["note"] = "passage has no checkable sentences (tables or code only); human look needed"
    elif date_same and cov >= 0.95:
        out["verdict"] = "unchanged"
    else:
        out["verdict"] = "changed"
        out["why"] = ("date differs" if not date_same else "date same but text differs") + \
                     ", %d%% of cited sentences found live" % round(cov * 100)
        near = nearest_live(missing, live_text)
        os.makedirs(os.path.join(outdir, "diffs"), exist_ok=True)
        name = "%s__%d.txt" % (rec_id, idx)
        target = os.path.realpath(os.path.join(outdir, "diffs", name))
        if not target.startswith(os.path.realpath(os.path.join(outdir, "diffs")) + os.sep):
            out.update(verdict="baseline-error", note="record id would write outside the output folder")
            return out
        with open(target, "w", encoding="utf-8") as f:
            f.write("RECORD %s source %d\n%s lines %s\nlive %s\nfrozen ms.date %s, live ms.date %s\n\n"
                    % (rec_id, idx, src["path"], src.get("lines"), out["liveUrl"], out["frozenMsDate"], live_date))
            f.write("Cited sentences NOT found on the live page, with closest live sentence:\n\n")
            for m in missing:
                f.write("FROZEN: %s\n" % m)
                for n in near.get(m, []):
                    f.write("LIVE  : %s\n" % n)
                f.write("\n")
        out["diffFile"] = "diffs/" + name
    return out


def escape_cmd(s):
    """Escape text for a GitHub workflow command so data cannot start a new command."""
    return str(s).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A").replace(":", "%3A").replace(",", "%2C")


def escape_msg(s):
    return str(s).replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def run(record_files, pins, out, delay=1.0, raw_delay=0.15, fixtures=None, max_pages=0):
    os.makedirs(out, exist_ok=True)
    http_raw = Http(raw_delay, os.path.join(fixtures, "raw") if fixtures else None)
    http_live = Http(delay, os.path.join(fixtures, "live") if fixtures else None)
    recs, results = [], []
    for f in record_files:
        try:
            d = json.load(open(f, encoding="utf-8"))
        except Exception:
            continue
        if d.get("type") == "knowledge" and d.get("sources"):
            d["_file"] = safe(f)
            d["id"] = safe(d.get("id"))[:120]
            recs.append(d)
    pages = set()
    for d in recs:
        verdicts = []
        # Pages the record cites from the fresh baselines. A frozen source on such a page is history: the
        # migration tool adds the baseline source only when every frozen source on that page was found in it.
        # A baseline source counts only when the page its file path points to is the page its url names, so a
        # baseline source for another page can never silence a frozen source.
        fresh_pages = set()
        for s in d["sources"]:
            if isinstance(s, dict) and (pins.get(s.get("pin")) or {}).get("repo") == BASELINES_REPO:
                bpath = str(s.get("path") or "")
                if re.fullmatch(r"[A-Za-z0-9_./ -]+", bpath) and ".." not in bpath.split("/") \
                        and not bpath.startswith("/") and "/includes/" not in bpath:
                    derived = LEARN + "/" + re.sub(r"\.md$", "", bpath)
                    if norm_url(derived) == norm_url(str(s.get("url") or "")):
                        fresh_pages.add(norm_url(derived))
        for i, s in enumerate(d["sources"], 1):
            key = norm_url(str(s.get("url") or ""))
            if max_pages and key not in pages and len(pages) >= max_pages:
                continue
            pages.add(key)
            spin = pins.get(s.get("pin")) or {}
            if key in fresh_pages and spin.get("repo") != BASELINES_REPO and spin.get("pinKind") != "live-capture":
                r = {"record": safe(d["id"]), "n": i, "pin": safe(s.get("pin")), "path": safe(s.get("path")),
                     "lines": safe(s.get("lines")), "liveUrl": safe(s.get("url")), "verdict": "superseded",
                     "note": "the record cites the fresh baselines for this page; this frozen source is history"}
                results.append(r)
                verdicts.append(r["verdict"])
                continue
            r = check_source(d["id"], i, s, pins, http_raw, http_live, out)
            results.append(r)
            verdicts.append(r["verdict"])
        d["_v"] = max(verdicts, key=lambda v: RANK[v]) if verdicts else "not-checked"
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    rep = {"generated": stamp, "mode": "fixtures" if fixtures else "live",
           "records": [{"id": d["id"], "file": d["_file"], "scriptVerdict": d["_v"]} for d in recs],
           "sources": results}
    with open(os.path.join(out, "report.json"), "w", encoding="utf-8") as f:
        json.dump(rep, f, indent=1)
    md = render_md(rep, recs, results, pages)
    with open(os.path.join(out, "report.md"), "w", encoding="utf-8") as f:
        f.write(md)
    return rep, md


def render_md(rep, recs, results, pages):
    cnt, scnt = {}, {}
    for d in recs:
        cnt[d["_v"]] = cnt.get(d["_v"], 0) + 1
    for r in results:
        scnt[r["verdict"]] = scnt.get(r["verdict"], 0) + 1
    lines = ["# Live check report (%s, %s)" % (rep["mode"], rep["generated"]), "",
             "Records: %d. Sources: %d. Distinct pages: %d." % (len(recs), len(results), len(pages)), "",
             "Records by script verdict: %s" % json.dumps(cnt, sort_keys=True), "",
             "Sources by script verdict: %s" % json.dumps(scnt, sort_keys=True), "",
             "| Record | Verdict | Sources needing a look |", "|---|---|---|"]
    for d in recs:
        bad = ["%s lines %s: %s (%s)" % (r["path"], r["lines"], r["verdict"], r.get("why") or r.get("note") or "")
               for r in results if r["record"] == d["id"] and r["verdict"] not in ("unchanged",)]
        lines.append("| %s | %s | %s |" % (d["id"], d["_v"], "<br>".join(b.replace("|", "/") for b in bad)))
    notes = [r for r in results if r.get("urlNote")]
    if notes:
        lines += ["", "## URL cross-check disagreements (review the mapping)", ""]
        lines += ["- %s source %d: %s (record says %s)" % (r["record"], r["n"], r["urlNote"], r["liveUrl"]) for r in notes]
    lines.append("")
    return "\n".join(lines)


def annotations(rep, outdir=None, limit=40000):
    """One annotation with the whole table (readable through the Checks API), plus
    one per record that needs attention (GitHub shows at most ten per type)."""
    bad = [r for r in rep["records"] if r["scriptVerdict"] in ATTENTION]
    head = "live check: %d records, %d need attention" % (len(rep["records"]), len(bad))
    body = [head] + ["%s: %s" % (r["id"], r["scriptVerdict"]) for r in rep["records"]]
    for s in rep["sources"]:
        if s["verdict"] in ATTENTION or s["verdict"] == "skipped-capture":
            body.append("  %s source %d %s lines %s -> %s %s" % (s["record"], s["n"], s["path"], s["lines"], s["verdict"], s.get("why") or s.get("note") or ""))
    # Cloud sessions cannot read job logs, only annotations, so the diff texts go in here too (cut at limit).
    for s in rep["sources"]:
        if s.get("diffFile") and outdir:
            with open(os.path.join(outdir, s["diffFile"]), encoding="utf-8") as f:
                body.append("\n--- " + s["diffFile"] + "\n" + f.read())
    text = "\n".join(body)
    if len(text) > limit:
        text = text[:limit] + "\n[cut, full diffs are in the job log]"
    res = [("::notice title=%s::%s" % (escape_cmd("livecheck-summary"), escape_msg(text)))]
    for r in bad[:10]:
        res.append("::warning file=%s,title=%s::%s" % (escape_cmd(r["file"]), escape_cmd("livecheck " + r["scriptVerdict"]),
                                                       escape_msg("%s: see the live check summary" % r["id"])))
    return res


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("records", nargs="*", help="record .json files")
    ap.add_argument("--list", help="text file with one record path per line")
    ap.add_argument("--pins", default="content/kb/pins")
    ap.add_argument("--out", required=True)
    ap.add_argument("--delay", type=float, default=1.0, help="seconds between Learn requests")
    ap.add_argument("--max-pages", type=int, default=0)
    ap.add_argument("--fixtures", default=None, help="test mode: folders raw/ and live/ of saved pages, no network")
    ap.add_argument("--github", action="store_true", help="print workflow annotations and append to the step summary")
    a = ap.parse_args(argv)
    files = list(a.records)
    if a.list:
        files += [l.strip() for l in open(a.list, encoding="utf-8") if l.strip()]
    if not files:
        print("No records to check.")
        return 0
    rep, md = run(files, load_pins(a.pins), a.out, a.delay, fixtures=a.fixtures, max_pages=a.max_pages)
    # Every printed line starts with a space, so no line can begin with :: (a workflow command).
    print("\n".join(" " + l for l in md[:6000].split("\n")))
    if a.github:
        for line in annotations(rep, a.out):
            print(line)
        summ = os.environ.get("GITHUB_STEP_SUMMARY")
        if summ:
            with open(summ, "a", encoding="utf-8") as f:
                f.write(md[:900000])
    return 1 if any(r["verdict"] in ATTENTION for r in rep["sources"]) else 0


if __name__ == "__main__":
    sys.exit(main())
