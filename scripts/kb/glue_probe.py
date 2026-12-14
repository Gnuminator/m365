"""One-off probe: does Learn's markdown form glue words at inline markup, and does the HTML form keep the space?
About 10 plain GETs at one per second. Prints short snippets only. Delete after use."""
import re, sys, time, urllib.request

PAGES = [
    ("https://learn.microsoft.com/en-us/intune/device-updates/apple/monitor-reports", r"expand.{0,40}Monitor.{0,30}then"),
    ("https://learn.microsoft.com/en-us/autopilot/device-preparation/compare", r"customization of deployment.{0,30}OOBE"),
]

def get(url, accept):
    req = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "m365-baselines-glue-probe"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.headers.get("content-type", ""), r.read().decode("utf-8", "replace")

for url, pat in PAGES:
    for label, accept in (("markdown", "text/markdown"), ("html", "text/html")):
        try:
            ct, body = get(url, accept)
        except Exception as e:
            print("probe", label, url, "ERROR", e)
            continue
        m = re.search(pat, body, re.S)
        print("probe", label, url.rsplit("/", 1)[1], ct[:30], len(body))
        print("probe   snippet:", repr(body[max(0, m.start() - 30): m.end() + 60]) if m else "NOT FOUND")
        time.sleep(1)
