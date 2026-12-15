#!/usr/bin/env python3
"""Fetch fresh text baselines of Microsoft Learn pages. Read only towards Learn.

For each page URL it asks learn.microsoft.com for the markdown form of the page
(Accept: text/markdown), sends the stored ETag so an unchanged page answers 304 with no body,
and writes one file per page into a working copy of the baselines repo:

    <out>/<service>/<path>.md       header block, then the page text as Learn gave it (plus the spaces
                                    its markdown drops at bold, link and line-break boundaries, put back
                                    from the HTML form of the page, see restore_spaces)
    <out>/_state/checked.json       url -> date of the last successful check (one small file)
    <out>/_state/gone.json          url -> date a page was last seen as 404 or 410

The header block is plain key: value lines between two lines of three dashes:
  source, read_on, checked_on, etag, last_modified, learn_updated_at, ms_date_note,
  sha256 (of the body below the header), fetcher, licence.
Header values come from the server, so they are cut to printable ASCII and bounded.

Change test: a 304 means nothing changed. A 200 is compared by sha256 of the normalised body, so a
new ETag with the same text is not reported as a change. Learn's ms.date is never trusted.

Politeness: one connection, one request per second at most (the delay cannot be set lower), an
identified user agent, no retries, and the whole run stops at the first 429 or 503 (throttling) or
after three other failures in a row.
Only https://learn.microsoft.com is ever contacted. Nothing is deleted: a page that disappears is
recorded in gone.json and its old file stays (labelled history, never silently dropped).

Python 3.9+, standard library only.
Example:
  python3 -I scripts/kb/baseline_fetch.py --urls urls.txt --out ../m365-baselines --report report.json
  python3 -I scripts/kb/baseline_fetch.py --records content/kb/knowledge --out ../m365-baselines
"""
import argparse, datetime, glob, hashlib, html.parser, json, os, re, sys, time
import urllib.error, urllib.parse, urllib.request

HOST = "learn.microsoft.com"
UA = "m365-kb-baselines/1.0 (read-only; one connection; about 1 request per second; +https://github.com/Gnuminator/m365)"
FETCHER = "baseline_fetch/2"
LICENCE = "Microsoft Learn text, CC BY 4.0, copied as Learn gave it except that spaces its markdown dropped at bold, link and line-break boundaries are put back, attribution: Microsoft. Read on the date above."
MAX_BYTES = 5_000_000
SAFE_PATH = re.compile(r"^[a-z0-9][a-z0-9._-]*(/[a-z0-9][a-z0-9._-]*)*$")


def today():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")


def clean(v, n=200):
    return re.sub(r"[^\x20-\x7e]", "?", str(v)).replace("\n", " ")[:n]


def normalise_url(url):
    """Return the canonical https en-us style URL without locale, fragment or query, or None if not acceptable."""
    try:
        p = urllib.parse.urlsplit(url.strip())
    except ValueError:
        return None
    if p.scheme != "https" or p.hostname != HOST or p.port not in (None, 443) or p.username or p.password:
        return None
    path = re.sub(r"^/[a-z]{2}-[a-z]{2}(?=/)", "", p.path.lower()).strip("/")
    if not path or not SAFE_PATH.match(path):
        return None
    return "https://%s/%s" % (HOST, path)


def file_for(url, out):
    """Where a page lives. Mirrors the URL path, always with an .md ending."""
    path = url.split("://", 1)[1].split("/", 1)[1]
    return os.path.join(out, path + ".md")


def normalise_body(text):
    text = text.lstrip("﻿").replace("\r\n", "\n").replace("\r", "\n")
    text = "\n".join(l.rstrip() for l in text.split("\n"))
    return text.strip("\n") + "\n"


def split_front_matter(text):
    """Learn's markdown starts with front matter. Return (dict of simple keys, body)."""
    m = re.match(r"\s*---\s*\n(.*?)\n---\s*\n?", text, re.S)
    if not m:
        return {}, text
    fm = {}
    for line in m.group(1).split("\n"):
        k = re.match(r"([A-Za-z0-9_.-]+):\s*(.*)$", line)
        if k:
            fm[k.group(1)] = k.group(2).strip().strip("'\"")
    return fm, text[m.end():]


def make_file(url, final_url, etag, last_mod, fm, body, sha, read_on):
    head = [
        ("source", url), ("read_on", read_on), ("checked_on", read_on), ("etag", etag),
        ("last_modified", last_mod), ("learn_updated_at", fm.get("updated_at", "")),
        ("learn_canonical", fm.get("canonicalUrl", "")), ("sha256", sha), ("fetcher", FETCHER), ("licence", LICENCE),
    ]
    lines = ["---"] + ["%s: %s" % (k, clean(v)) for k, v in head] + ["---", ""]
    return "\n".join(lines) + body


def read_header(path):
    """Header of an existing baseline file as a dict, or {}."""
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read(4000)
    except OSError:
        return {}
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if not m:
        return {}
    return dict(l.split(": ", 1) for l in m.group(1).split("\n") if ": " in l)


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, sort_keys=True)
        f.write("\n")


class Response:
    def __init__(self, status, headers=None, body=b"", final=None):
        self.status, self.headers, self.body, self.final = status, headers or {}, body, final


def http_get(url, headers):
    """One GET with urllib. Redirects are followed by urllib, only on the same host."""
    class SameHost(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, hdrs, newurl):
            if urllib.parse.urlsplit(newurl).hostname != HOST:
                return None
            return super().redirect_request(req, fp, code, msg, hdrs, newurl)
    opener = urllib.request.build_opener(SameHost)
    req = urllib.request.Request(url, headers=dict({"User-Agent": UA}, **headers), method="GET")
    try:
        r = opener.open(req, timeout=30)
        return Response(r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(MAX_BYTES + 1), r.geturl())
    except urllib.error.HTTPError as e:
        return Response(e.code, {k.lower(): v for k, v in e.headers.items()}, b"", url)
    except Exception as e:  # network trouble is a result, never a crash
        return Response("error:" + type(e).__name__, {}, b"", url)


# --- Missing spaces in Learn's markdown -------------------------------------------------------
# Learn's markdown form drops the space at some inline markup boundaries: "**Monitor** and" comes
# out as "**Monitor**and", and a <br> inside a table cell vanishes ("deployment<br>and" becomes
# "deploymentand"). The HTML form of the same page keeps the space. The page text itself is never
# changed: we only put back a space that the HTML shows and the markdown lost, and nothing else.
# Every other character stays as Learn gave it, so quotes copied from the file stay valid.

_INLINE_TAGS = {"a", "strong", "b", "em", "i", "code", "span", "sub", "sup", "kbd", "abbr", "u", "mark", "small",
                "s", "del", "ins", "q", "cite", "var", "samp", "time", "bdi", "bdo", "wbr"}
_MARKUP_TAGS = {"a", "strong", "b", "em", "i", "code"}  # tags that turn into markdown markers
_SKIP_TAGS = {"script", "style", "pre", "svg", "button", "template", "noscript"}
_OPEN_RX = {"strong": r"(?:\*\*|__)", "b": r"(?:\*\*|__)", "em": r"[*_]", "i": r"[*_]", "code": "`", "a": r"\["}
_CLOSE_RX = dict(_OPEN_RX, a=r"\]\([^)\s]*\)")
_ENTITY_RX = {">": "(?:>|&gt;)", "<": "(?:<|&lt;)", "&": "(?:&|&amp;)"}


_ESCAPABLE = "_*[]()#|~`"  # markdown may write these with a backslash in front (LOG\_ERR)


def _rx(text):
    return "".join(_ENTITY_RX.get(c) or (r"\\?" + re.escape(c) if c in _ESCAPABLE else re.escape(c)) for c in text)


class _Joins(html.parser.HTMLParser):
    """Finds the places in the article where two text pieces meet across inline markup or a <br>
    and the HTML has whitespace there. Each place is (left word end, right word start, closes, opens)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.joins, self.on, self.skip, self.depth, self.seen_text = [], False, 0, 0, False
        self._reset()

    def _reset(self):
        self.last, self.ws, self.closes, self.opens, self.br = "", False, [], [], False

    def _flush(self):
        self._reset()

    def handle_starttag(self, tag, attrs):
        if not self.on:
            if tag == "div" and "content" in (dict(attrs).get("class") or "").split():
                self.on = True
            return
        if tag in _SKIP_TAGS:
            self.skip += 1
            self._flush()
        elif tag == "br":
            if self.last:
                self.br, self.ws = True, True
        elif tag in _INLINE_TAGS:
            if tag in _MARKUP_TAGS and self.last:
                self.opens.append(tag)
        elif tag not in ("wbr",):
            self._flush()

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag in _SKIP_TAGS:
            self.skip = max(0, self.skip - 1)
        elif tag in _MARKUP_TAGS:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if not self.on:
            return
        if tag in _SKIP_TAGS:
            self.skip = max(0, self.skip - 1)
            self._flush()
        elif tag == "main":
            self.on = False
        elif tag in _INLINE_TAGS:
            if tag in _MARKUP_TAGS and self.last:
                self.closes.append(tag)
        else:
            self._flush()

    def handle_data(self, data):
        if not self.on or self.skip:
            return
        if not data.strip():
            if data and self.last:
                self.ws = True
            return
        self.seen_text = True
        if self.last and self.ws | data[0].isspace() and (self.closes or self.opens or self.br):
            tail = re.split(r"\s", self.last.rstrip())[-1][-12:]
            head = re.split(r"\s", data.lstrip())[0][:12]
            if tail and head and len(tail) + len(head) >= 6:
                self.joins.append((tail, head, self.closes, self.opens))
        self.last = data
        self.ws, self.closes, self.opens, self.br = data[-1].isspace(), [], [], False


def _fenced_spans(text):
    """(start, end) offsets of fenced code blocks (lines starting with three backticks). The HTML
    side skips <pre>, so a match inside a fence can never be the place the HTML meant."""
    spans, start = [], None
    for m in re.finditer(r"^[ \t]*```.*$\n?", text, re.M):
        if start is None:
            start = m.start()
        else:
            spans.append((start, m.end()))
            start = None
    if start is not None:
        spans.append((start, len(text)))
    return spans


def restore_spaces(md_body, html_text):
    """Return (markdown with the lost spaces put back, stats). Only spaces are ever added.
    stats["error"] is set when the HTML could not be used (parse failure, or no article text found,
    for example a changed page layout or an interstitial). The caller must then not write the page."""
    parser = _Joins()
    try:
        parser.feed(html_text)
        parser.close()
    except Exception:  # odd HTML is a result, never a crash
        return md_body, {"sites": 0, "fixed": 0, "already_ok": 0, "unmatched": 0, "error": "html parse"}
    if not parser.seen_text:
        return md_body, {"sites": 0, "fixed": 0, "already_ok": 0, "unmatched": 0, "error": "no article text in html"}
    stats = {"sites": len(parser.joins), "fixed": 0, "already_ok": 0, "unmatched": 0, "error": ""}
    out, pos = md_body, 0
    for tail, head, closes, opens in parser.joins:
        if any(t not in _OPEN_RX for t in closes + opens):
            stats["unmatched"] += 1
            continue
        ws = r"[ \t]*"
        # Learn's markdown sometimes drops a link's brackets but keeps the other markers, so the
        # link markers (and only those) may be absent in the markdown.
        def mark(t, table):
            return ws + (r"(?:%s)?" % table[t] if t == "a" else table[t])
        rx = (_rx(tail) + "(?P<s>)" + "".join(mark(t, _CLOSE_RX) for t in closes) + "(?P<at>)"
              + "".join(mark(t, _OPEN_RX) for t in opens) + ws + "(?P<e>)" + _rx(head))
        fenced = _fenced_spans(out)
        m = next((c for c in re.compile(rx).finditer(out, pos)
                  if not any(a <= c.start("at") < b for a, b in fenced)), None)
        if not m:
            # Learn's markdown sometimes shows no markup at all here (a link or bold dropped). If the
            # two words are already apart in the markdown, there is nothing to repair.
            plain = re.compile(_rx(tail) + r"\s+" + _rx(head))
            if any(not any(a <= c.start() < b for a, b in fenced) for c in plain.finditer(out, pos)):
                stats["already_ok"] += 1
            else:
                stats["unmatched"] += 1
            continue
        if re.search(r"\s", out[m.end("s"):m.start("e")]):
            stats["already_ok"] += 1
            pos = m.start("e")
            continue
        at = m.start("at")
        out = out[:at] + " " + out[at:]
        pos = m.start("e") + 1
        stats["fixed"] += 1
    return out, stats


def run(urls, out, fetch=http_get, delay=1.0, sleep=time.sleep, now=today, limit=None, full=False):
    """Fetch every url. Returns the report dict. `fetch` and `sleep` can be replaced in tests.
    full=True sends no ETag, so every page is read again in full and compared by hash. This is the
    weekly safety net for a silent edit that a 304 would hide."""
    report = {"new": [], "changed": [], "unchanged": [], "gone": [], "moved": [], "rejected": [], "errors": [],
              "stopped": "", "requests": 0, "spaces_restored": 0, "spaces_unmatched": 0}
    checked_p, gone_p = os.path.join(out, "_state", "checked.json"), os.path.join(out, "_state", "gone.json")
    checked, gone = load_json(checked_p), load_json(gone_p)
    fails, date = 0, now()
    for raw in urls[:limit]:
        url = normalise_url(raw)
        if not url:
            report["rejected"].append(clean(raw, 120))
            continue
        path = file_for(url, out)
        old = read_header(path)
        headers = {"Accept": "text/markdown"}
        if old.get("etag") and not full:
            headers["If-None-Match"] = old["etag"]
        report["requests"] += 1
        r = fetch(url, headers)
        sleep(delay)
        if r.status in (429, 503):
            ra = clean(r.headers.get("retry-after", ""), 40)
            report["stopped"] = "%s from Learn, stopped the run at once (try again later)%s" % (
                r.status, ", Retry-After: " + ra if ra else "")
            break
        if r.status == 304:
            checked[url] = date
            gone.pop(url, None)
            report["unchanged"].append(url)
            fails = 0
            continue
        if r.status in (404, 410):
            gone[url] = date
            report["gone"].append(url)
            fails = 0
            continue
        if r.status != 200 or len(r.body) > MAX_BYTES:
            report["errors"].append("%s %s" % (url, clean(r.status, 40)))
            fails += 1
            if fails >= 3:
                report["stopped"] = "three failures in a row, stopped the run"
                break
            continue
        ctype = r.headers.get("content-type", "")
        if "markdown" not in ctype:
            report["errors"].append("%s not markdown (%s)" % (url, clean(ctype, 60)))
            continue
        final = normalise_url(r.final or url)
        if final and final != url:
            report["moved"].append("%s -> %s" % (url, final))
            url, path = final, file_for(final, out)
            old = read_header(path)
        fm, body = split_front_matter(normalise_body(r.body.decode("utf-8", "replace")))
        body = normalise_body(body)
        # Learn's markdown loses some spaces at inline markup, so read the HTML form of the same page
        # and put those spaces back (see restore_spaces). No HTML means no write: never save glued text.
        hr = fetch(r.final or url, {"Accept": "text/html"})
        report["requests"] += 1
        sleep(delay)
        if hr.status in (429, 503):
            ra = clean(hr.headers.get("retry-after", ""), 40)
            report["stopped"] = "%s from Learn, stopped the run at once (try again later)%s" % (
                hr.status, ", Retry-After: " + ra if ra else "")
            break
        if hr.status != 200 or len(hr.body) > MAX_BYTES or "html" not in hr.headers.get("content-type", ""):
            report["errors"].append("%s HTML form not usable (%s)" % (url, clean(hr.status, 40)))
            fails += 1
            if fails >= 3:
                report["stopped"] = "three failures in a row, stopped the run"
                break
            continue
        body, st = restore_spaces(body, hr.body.decode("utf-8", "replace"))
        if st["error"]:
            report["errors"].append("%s HTML form not usable (%s)" % (url, clean(st["error"], 60)))
            fails += 1
            if fails >= 3:
                report["stopped"] = "three failures in a row, stopped the run"
                break
            continue
        fails = 0
        report["spaces_restored"] += st["fixed"]
        report["spaces_unmatched"] += st["unmatched"]
        sha = hashlib.sha256(body.encode("utf-8")).hexdigest()
        etag, lm = r.headers.get("etag", ""), r.headers.get("last-modified", "")
        checked[url] = date
        gone.pop(url, None)
        if old.get("sha256") == sha:
            # same text, maybe a new ETag: keep the file but remember the ETag so the next check is a 304
            if old.get("etag") != clean(etag):
                _write(path, make_file(url, r.final, etag, lm, fm, body, sha, old.get("read_on", date)))
            report["unchanged"].append(url)
            continue
        _write(path, make_file(url, r.final, etag, lm, fm, body, sha, date))
        report["changed" if old else "new"].append(url)
        gone.pop(url, None)
    save_json(checked_p, checked)
    save_json(gone_p, gone)
    return report


def _write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def urls_from_records(folder):
    seen = {}
    for f in sorted(glob.glob(os.path.join(folder, "*.json"))):
        try:
            with open(f, encoding="utf-8") as fh:
                rec = json.load(fh)
        except (OSError, ValueError):
            continue
        for s in rec.get("sources", []) if isinstance(rec, dict) else []:
            u = normalise_url(s.get("url", "")) if isinstance(s, dict) else None
            if u:
                seen[u] = True
    return sorted(seen)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--urls", help="text file, one Learn URL per line")
    g.add_argument("--records", help="folder of knowledge records; all cited URLs are fetched")
    ap.add_argument("--out", required=True, help="working copy of the baselines repo")
    ap.add_argument("--report", help="write the report as JSON here")
    ap.add_argument("--delay", type=float, default=1.0, help="seconds between requests, never below 1.0")
    ap.add_argument("--limit", type=int, help="only the first N urls (for a trial)")
    ap.add_argument("--full", action="store_true", help="full check: no ETag sent, every page read and compared by hash")
    a = ap.parse_args()
    if a.urls:
        with open(a.urls, encoding="utf-8") as f:
            urls = [l.strip() for l in f if l.strip() and not l.startswith("#")]
    else:
        urls = urls_from_records(a.records)
    rep = run(urls, a.out, delay=max(a.delay, 1.0), limit=a.limit, full=a.full)
    if a.report:
        save_json(a.report, rep)
    print("baseline fetch: %s" % json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in rep.items()}, sort_keys=True))
    if rep["stopped"]:
        print("STOPPED: " + rep["stopped"])
    return 1 if rep["stopped"] else 0


if __name__ == "__main__":
    sys.exit(main())
