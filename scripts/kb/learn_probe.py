#!/usr/bin/env python3
"""One-off, read-only probe of what learn.microsoft.com exposes. Design input only.

Answers, from a GitHub runner, the questions in docs/design (fresh baselines):
  - what robots.txt says (and which sitemaps it names),
  - whether sitemaps exist and carry lastmod,
  - which response headers and page-head meta tags a page gives (ETag, Last-Modified, ms.date, ...),
  - whether a conditional GET (If-None-Match / If-Modified-Since) returns 304,
  - whether two GETs of the same page give the same text hash (is the page stable between fetches),
  - whether any 429 or Retry-After shows up at about one request per second,
  - whether Accept: text/markdown gives anything other than HTML.

Safety: plain GET to learn.microsoft.com only, identified user agent, about 1 request per second,
at most 70 requests in total, stops at the first 429. Nothing is written except --out. Everything
read from the server is data: only whitelisted header and meta names are kept, values are cut and
reduced to printable ASCII, and every printed line is escaped so it cannot become a workflow command.

Python 3.9+, standard library only. Example: python3 -I scripts/kb/learn_probe.py --out out
"""
import argparse, hashlib, html, json, re, sys, time
import urllib.error, urllib.request

HOST = "https://learn.microsoft.com"
UA = "m365-kb-probe/1.0 (read-only; plain GET; one-off design probe; +https://github.com/Gnuminator/m365)"
MAX_REQUESTS = 70
READ_CAP = 3_000_000
PAGES = [
    "https://learn.microsoft.com/entra/identity/hybrid/common-scenarios",
    "https://learn.microsoft.com/entra/identity/authentication/concept-sspr-policy",
    "https://learn.microsoft.com/entra/identity/users/users-bulk-delete",
    "https://learn.microsoft.com/entra/identity/identity/how-to-authentication-passkeys-fido2",
    "https://learn.microsoft.com/entra/workload-id/workload-identities-github-immutable-subjects",
    "https://learn.microsoft.com/entra/identity/conditional-access/policy-alt-all-users-compliant-hybrid-or-mfa",
    "https://learn.microsoft.com/entra/id-governance/privileged-identity-management/groups-role-settings",
    "https://learn.microsoft.com/intune/device-configuration/templates/troubleshoot-zebra-mx-android",
    "https://learn.microsoft.com/intune/advanced-analytics/",
    "https://learn.microsoft.com/intune/device-configuration/templates/ref-vpn-settings-windows",
    "https://learn.microsoft.com/intune/device-management/actions/delete",
    "https://learn.microsoft.com/intune/device-configuration/migrate-group-policy",
    "https://learn.microsoft.com/intune/device-security/microsoft-tunnel/overview",
    "https://learn.microsoft.com/intune/fundamentals/role-based-access-control/multi-admin-approval",
    "https://learn.microsoft.com/defender-endpoint/import-export-exploit-protection-emet-xml",
    "https://learn.microsoft.com/defender-endpoint/microsoft-defender-passive-mode",
    "https://learn.microsoft.com/defender-endpoint/troubleshoot-problems-with-tamper-protection.yml",
    "https://learn.microsoft.com/defender-endpoint/manage-tamper-protection-microsoft-365-defender",
    "https://learn.microsoft.com/defender-xdr/compare-rbac-roles",
    "https://learn.microsoft.com/defender-xdr/microsoft-365-defender",
]
KEEP_HEADERS = ["content-type", "content-length", "etag", "last-modified", "cache-control", "age",
                "retry-after", "vary", "x-ratelimit-limit", "x-ratelimit-remaining", "content-language"]
# Meta names worth recording. Anything else is counted but not kept.
KEEP_META = {"ms.date", "updated_at", "git_commit_id", "document_id", "original_content_git_url",
             "ms.service", "ms.subservice", "ms.topic", "ms.update", "locale", "ms.author", "author",
             "ms.prod", "ms.collection", "ms.localizationpriority", "scope", "site_name", "ms.contentid",
             "page_type", "robots"}

count = {"n": 0}
stop = {"on": False, "why": ""}


def clean(v, n=160):
    v = re.sub(r"[^\x20-\x7e]", "?", str(v))
    return v[:n]


def get(url, headers=None, delay=1.0):
    """One GET. Returns dict with status, headers, body bytes (capped). Counts requests, stops on 429."""
    if stop["on"] or count["n"] >= MAX_REQUESTS:
        return {"status": "skipped", "headers": {}, "body": b"", "final": url}
    count["n"] += 1
    h = {"User-Agent": UA, "Accept": "text/html,text/plain"}
    h.update(headers or {})
    t0 = time.time()
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=h, method="GET"), timeout=30)
        body = r.read(READ_CAP)
        res = {"status": r.status, "headers": {k.lower(): v for k, v in r.headers.items()}, "body": body,
               "final": r.geturl()}
    except urllib.error.HTTPError as e:
        res = {"status": e.code, "headers": {k.lower(): v for k, v in e.headers.items()}, "body": b"",
               "final": url}
        if e.code == 429:
            stop["on"], stop["why"] = True, "429 on " + url
    except Exception as e:  # network trouble is data, not a crash
        res = {"status": "error:" + type(e).__name__, "headers": {}, "body": b"", "final": url}
    res["ms"] = int((time.time() - t0) * 1000)
    time.sleep(delay)
    return res


def metas(text):
    found, other = {}, 0
    for m in re.finditer(r"<meta\s+([^>]*?)/?>", text, re.I | re.S):
        a = dict((k.lower(), v) for k, v in re.findall(r'([\w:.-]+)\s*=\s*"([^"]*)"', m.group(1)))
        name = (a.get("name") or a.get("property") or "").lower()
        if name in KEEP_META:
            found.setdefault(name, clean(html.unescape(a.get("content", "")), 120))
        elif name:
            other += 1
    return found, other


def body_hash(text):
    m = re.search(r"<main\b.*?</main>", text, re.I | re.S)
    seg = m.group(0) if m else text
    seg = re.sub(r"<(script|style)\b.*?</\1>", " ", seg, flags=re.I | re.S)
    seg = re.sub(r"<[^>]+>", " ", seg)
    seg = re.sub(r"\s+", " ", html.unescape(seg)).strip().lower()
    return hashlib.sha256(seg.encode()).hexdigest()[:16], len(seg), bool(m)


def probe_robots():
    r = get(HOST + "/robots.txt")
    text = r["body"].decode("utf-8", "replace")
    lines = [clean(l, 140) for l in text.splitlines() if l.strip()]
    return {"status": r["status"], "bytes": len(r["body"]), "line_count": len(lines),
            "sitemaps": [l for l in lines if l.lower().startswith("sitemap")][:10],
            "agent_and_delay_lines": [l for l in lines if re.match(r"(?i)(user-agent|crawl-delay)", l)][:12],
            "disallow_sample": [l for l in lines if l.lower().startswith("disallow")][:20]}


def probe_sitemaps(urls):
    out = []
    for u in urls[:2]:
        m = re.search(r"(https://learn\.microsoft\.com\S*)", u)
        if not m:
            continue
        r = get(m.group(1))
        text = r["body"].decode("utf-8", "replace")
        locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", text)
        out.append({"url": clean(m.group(1)), "status": r["status"], "bytes": len(r["body"]),
                    "loc_count": len(locs), "lastmod_count": len(re.findall(r"<lastmod>", text)),
                    "is_index": "<sitemapindex" in text, "gzip_hint": "gzip" in r["headers"].get("content-type", ""),
                    "first_locs": [clean(x, 120) for x in locs[:3]],
                    "first_lastmod": re.findall(r"<lastmod>\s*([^<\s]+)", text)[:3]})
    if not out:
        for guess in ("/sitemap.xml", "/sitemap/sitemapindex.xml"):
            r = get(HOST + guess)
            out.append({"url": guess, "status": r["status"], "bytes": len(r["body"]),
                        "lastmod_count": len(re.findall(r"<lastmod>", r["body"].decode("utf-8", "replace")))})
    return out


def probe_page(url):
    a = get(url)
    ta = a["body"].decode("utf-8", "replace")
    mt, other = metas(ta)
    ha = body_hash(ta)
    row = {"url": clean(url, 140), "status": a["status"], "final": clean(a["final"], 140),
           "ms": a.get("ms"), "bytes": len(a["body"]),
           "headers": {k: clean(a["headers"][k], 80) for k in KEEP_HEADERS if k in a["headers"]},
           "meta": mt, "other_meta_count": other, "body_hash": ha[0], "body_chars": ha[1], "has_main": ha[2]}
    if a["status"] != 200:
        return row
    time.sleep(3)
    b = get(url)  # second plain GET: is the text stable between fetches
    tb = b["body"].decode("utf-8", "replace")
    row["second_get_same_hash"] = body_hash(tb)[0] == ha[0]
    row["second_get_same_ms_date"] = metas(tb)[0].get("ms.date") == mt.get("ms.date")
    cond = {}
    if "etag" in a["headers"]:
        cond["If-None-Match"] = a["headers"]["etag"]
    if "last-modified" in a["headers"]:
        cond["If-Modified-Since"] = a["headers"]["last-modified"]
    if cond:
        c = get(url, headers=cond)
        row["conditional_status"] = c["status"]
        row["conditional_sent"] = sorted(cond)
    else:
        row["conditional_status"] = "no etag or last-modified given"
    return row


def probe_markdown():
    url = PAGES[0]
    r = get(url, headers={"Accept": "text/markdown"})
    return {"status": r["status"], "content_type": clean(r["headers"].get("content-type", ""), 80),
            "starts_with": clean(r["body"][:60].decode("utf-8", "replace"), 60)}


PRIOR_ETAGS = {  # seen in round 1, to see whether the same ETag comes back from another runner and later
    PAGES[0]: '"4ypCJDcydf53MnvgXGWY9znqxzo="',
    PAGES[18]: '"4WtNwemWjfZILJPjMWQLwqdVit8="',
    PAGES[8]: '"4/o7wL6KA0imTmxVP54qobR4+pE="',
}
MD_PAGES = [PAGES[0], PAGES[9], PAGES[6]]


def words(s):
    return set(re.findall(r"[a-z0-9]{4,}", s.lower()))


def probe_round2():
    out = {}
    idx = get(HOST + "/_sitemaps/sitemapindex.xml")
    locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", idx["body"].decode("utf-8", "replace"))
    names = [l.rsplit("/", 1)[-1] for l in locs]
    prefixes = {}
    for n in names:
        p = re.sub(r"_\d+\.xml$", "", n)
        prefixes[p] = prefixes.get(p, 0) + 1
    want = [p for p in prefixes if p.endswith("_en-us") and re.search(r"entra|intune|defender|windows|mem", p)]
    out["index"] = {"status": idx["status"], "names": len(names), "en_us_prefix_count": sum(1 for p in prefixes if p.endswith("_en-us")),
                    "matching_prefixes": [clean(p, 80) + ":" + str(prefixes[p]) for p in sorted(want)][:40]}
    leafs = []
    for p in sorted(want)[:2]:
        leafs.append(HOST + "/_sitemaps/" + p + "_1.xml")
    out["leaf"] = []
    for u in leafs:
        r = get(u)
        t = r["body"].decode("utf-8", "replace")
        ents = re.findall(r"<url>\s*<loc>\s*([^<\s]+)\s*</loc>(?:\s*<lastmod>\s*([^<\s]+)\s*</lastmod>)?", t)
        known = {}
        for pg in PAGES:
            tail = pg.replace(HOST + "/", "").rstrip("/")
            for loc, lm in ents:
                if loc.endswith("/" + tail):
                    known[clean(tail, 90)] = lm
        out["leaf"].append({"url": clean(u, 120), "status": r["status"], "bytes": len(r["body"]), "entries": len(ents),
                            "with_lastmod": sum(1 for _, lm in ents if lm), "sample": [(clean(a, 100), b) for a, b in ents[:3]],
                            "known_pages_found": known})
    et = []
    for u, old in PRIOR_ETAGS.items():
        r = get(u)
        et.append({"url": clean(u, 100), "same_etag_as_round1": r["headers"].get("etag") == old,
                   "etag_now": clean(r["headers"].get("etag", ""), 60), "last_modified": clean(r["headers"].get("last-modified", ""), 40)})
    out["etag_stability"] = et
    md = []
    for u in MD_PAGES:
        r = get(u, headers={"Accept": "text/markdown"})
        t = r["body"].decode("utf-8", "replace")
        front = re.match(r"---\s*\n(.*?)\n---", t, re.S)
        keys = re.findall(r"(?m)^([A-Za-z0-9_.-]+):", front.group(1)) if front else []
        h = get(u)
        hw = words(re.sub(r"<[^>]+>", " ", html.unescape(h["body"].decode("utf-8", "replace"))))
        mw = words(t)
        item = {"url": clean(u, 100), "status": r["status"], "content_type": clean(r["headers"].get("content-type", ""), 60),
                "bytes": len(r["body"]), "etag": clean(r["headers"].get("etag", ""), 60),
                "last_modified": clean(r["headers"].get("last-modified", ""), 40),
                "front_matter_keys": [clean(k, 30) for k in keys[:30]],
                "headings": len(re.findall(r"(?m)^#{1,6} ", t)), "table_lines": len(re.findall(r"(?m)^\|", t)),
                "include_tags": t.count("[!INCLUDE"), "alert_tags": len(re.findall(r"\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]", t)),
                "tab_tags": t.count("#tab/"), "words_in_html_share": round(len(mw & hw) / max(1, len(mw)), 3),
                "first_body_chars": clean(t[front.end():front.end() + 300] if front else t[:300], 300).replace("\n", " ")}
        if r["headers"].get("etag"):
            c = get(u, headers={"Accept": "text/markdown", "If-None-Match": r["headers"]["etag"]})
            item["conditional_status"] = c["status"]
        md.append(item)
    out["markdown"] = md
    return out


def esc(s):
    return s.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--github", action="store_true", help="print annotations for the Checks API")
    ap.add_argument("--round", type=int, default=1)
    args = ap.parse_args()
    if args.round == 2:
        import os
        rep = probe_round2()
        rep["requests_made"], rep["stopped_early"] = count["n"], stop["why"]
        os.makedirs(args.out, exist_ok=True)
        full = json.dumps(rep, sort_keys=True)
        print("round 2 requests: %d" % count["n"])
        if args.github:
            chunks = [full[i:i + 3000] for i in range(0, len(full), 3000)]
            for i, c in enumerate(chunks):
                print("::notice title=%s::%s" % ("learnprobe2-%d-of-%d" % (i + 1, len(chunks)), esc(c)))
        return 0
    rep = {"ua": UA, "pages": []}
    rep["robots"] = probe_robots()
    rep["sitemaps"] = probe_sitemaps(rep["robots"]["sitemaps"])
    for u in PAGES:
        rep["pages"].append(probe_page(u))
    rep["markdown_accept"] = probe_markdown()
    rep["requests_made"] = count["n"]
    rep["stopped_early"] = stop["why"]
    ok = [p for p in rep["pages"] if p["status"] == 200]
    rep["summary"] = {
        "pages_ok": len(ok), "pages_total": len(PAGES),
        "with_etag": sum(1 for p in ok if "etag" in p["headers"]),
        "with_last_modified": sum(1 for p in ok if "last-modified" in p["headers"]),
        "with_ms_date": sum(1 for p in ok if "ms.date" in p["meta"]),
        "with_updated_at": sum(1 for p in ok if "updated_at" in p["meta"]),
        "with_git_commit_id": sum(1 for p in ok if "git_commit_id" in p["meta"]),
        "second_get_same_hash": sum(1 for p in ok if p.get("second_get_same_hash")),
        "conditional_304": sum(1 for p in ok if p.get("conditional_status") == 304),
        "redirected": sum(1 for p in rep["pages"] if p["final"].rstrip("/") != p["url"].rstrip("/")),
        "median_ms": sorted(p["ms"] for p in ok)[len(ok) // 2] if ok else None,
    }
    import os
    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, "probe.json"), "w") as f:
        json.dump(rep, f, indent=1, sort_keys=True)
    text = json.dumps(rep["summary"], sort_keys=True)
    print("probe summary: " + text)
    if args.github:
        # Annotation messages are short, so send the report in slices of about 3000 characters.
        full = json.dumps({k: v for k, v in rep.items() if k != "pages"}, sort_keys=True)
        chunks = [full[i:i + 3000] for i in range(0, len(full), 3000)]
        for i, c in enumerate(chunks):
            print("::notice title=%s::%s" % ("learnprobe-%d-of-%d" % (i + 1, len(chunks)), esc(c)))
        pg = json.dumps(rep["pages"], sort_keys=True)
        chunks = [pg[i:i + 3000] for i in range(0, len(pg), 3000)]
        for i, c in enumerate(chunks):
            print("::notice title=%s::%s" % ("learnprobe-pages-%d-of-%d" % (i + 1, len(chunks)), esc(c)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
