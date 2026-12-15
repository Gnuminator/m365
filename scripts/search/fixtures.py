"""A tiny fake baselines tree for the search layer tests."""
import os

HEADER = """---
source: https://learn.microsoft.com/intune/demo/{slug}
read_on: 2026-12-14
checked_on: 2026-12-14
etag: "abc"
last_modified: Mon, 14 Dec 2026 18:39:27 GMT
learn_updated_at: 2026-12-10T10:00:00.0000000Z
learn_canonical: https://learn.microsoft.com/en-us/intune/demo/{slug}/
sha256: 00
fetcher: baseline_fetch/2
licence: test
---
"""

PAGE = HEADER + """# Demo limits (preview) - Microsoft Intune

Intro paragraph about limits.

## Device limits

Each user can enroll up to 15 devices by default. The limit applies per user.

Important

Changing the limit does not remove devices that are already enrolled.

| Setting | Default | Notes |
| --- | --- | --- |
| Device limit | 15 | Per user |
| Group limit | 100 | Per tenant |

### Scripts

```powershell
Get-MgUser -UserId a_b.c --flag
```

After the script, wait ten minutes.
"""


def make_root(td, slug="limits"):
    os.makedirs(os.path.join(td, "intune", "demo"))
    with open(os.path.join(td, "intune", "demo", slug + ".md"), "w", encoding="utf-8") as f:
        f.write(PAGE.format(slug=slug))
    return td
