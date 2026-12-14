"""One-off probe: dump the markdown and HTML form of a few Learn pages (gzip + base64) for converter design.
12 plain GETs at one per second. Delete after use."""
import base64, gzip, sys, time, urllib.request

PAGES = ["intune/device-updates/apple/monitor-reports", "autopilot/device-preparation/compare", "intune/remote-help",
         "intune/epm/create-elevation-rules", "intune/endpoint-analytics", "intune/device-configuration/templates/ref-delivery-optimization-settings-windows"]

def get(url, accept):
    req = urllib.request.Request(url, headers={"Accept": accept, "User-Agent": "m365-baselines-glue-probe"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

for p in PAGES:
    for label, accept in (("md", "text/markdown"), ("html", "text/html")):
        try:
            b = get("https://learn.microsoft.com/en-us/" + p, accept)
        except Exception as e:
            print("DUMP", label, p, "ERROR", e); continue
        print("DUMPSTART", label, p.replace("/", "__"))
        z = base64.b64encode(gzip.compress(b)).decode()
        for i in range(0, len(z), 3000):
            print("DUMPLINE", z[i:i + 3000])
        print("DUMPEND")
        time.sleep(1)
