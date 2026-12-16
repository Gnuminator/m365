"""Shared helpers for the free search layer over the m365-baselines pages.

No AI and no network. Standard library only.
"""
import html
import importlib.util
import os
import re

CALLOUT_LABELS = ("Note", "Important", "Warning", "Tip", "Caution")
HEADER_END = "---"


def _load_livecheck():
    """Reuse the live-check normaliser so the index, the quote checker and the records agree."""
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, "..", "kb", "livecheck.py")
    spec = importlib.util.spec_from_file_location("m365_livecheck", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_LC = None


def livecheck():
    global _LC
    if _LC is None:
        _LC = _load_livecheck()
    return _LC


def norm_text(s):
    """Lower case, fold quotes and dashes, collapse white space (live-check rules)."""
    return livecheck().norm_text(s)


def md_to_text(md):
    return livecheck().md_to_text(md)


def plain(s):
    """Text as a reader sees it, folded for comparison."""
    return norm_text(md_to_text(s))


def read_page(path):
    """Return (header dict, all lines, index of first body line) for one baseline file.

    Lines are the file split on newline, so line numbers (1 based) match the pin format
    that records use: line n is lines[n - 1] of the whole file, header included.
    """
    with open(path, encoding="utf-8", newline="") as f:
        text = f.read().replace("\r\n", "\n")
    lines = text.split("\n")
    header = {}
    body_start = 0
    if lines and lines[0] == HEADER_END:
        for i in range(1, len(lines)):
            if lines[i] == HEADER_END:
                body_start = i + 1
                break
            m = re.match(r"([a-z_]+):\s?(.*)$", lines[i])
            if m:
                header[m.group(1)] = m.group(2)
    return header, lines, body_start


def words(s):
    return len(s.split())


FENCE = re.compile(r"^\s{0,3}(```+|~~~+)")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")


def parse_blocks(lines, body_start):
    """Walk the body once and yield blocks as dicts.

    kinds: heading, code, table, callout, prose. Every block is a contiguous run of file
    lines (start, end are 1 based and inclusive), so its text is an exact slice of the file.
    A code block keeps its fence lines. A callout is the label line plus the paragraph after it.
    """
    n = len(lines)
    i = body_start
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        m = FENCE.match(line)
        if m:
            fence = m.group(1)[0] * 3
            j = i + 1
            while j < n and not (lines[j].lstrip().startswith(fence)):
                j += 1
            end = min(j, n - 1)
            yield {"kind": "code", "start": i + 1, "end": end + 1,
                   "lang": line.strip().lstrip("`~").strip()}
            i = end + 1
            continue
        h = HEADING.match(line)
        if h:
            yield {"kind": "heading", "start": i + 1, "end": i + 1, "level": len(h.group(1)), "title": h.group(2)}
            i += 1
            continue
        if line.startswith("|"):
            j = i
            while j + 1 < n and lines[j + 1].startswith("|"):
                j += 1
            yield {"kind": "table", "start": i + 1, "end": j + 1}
            i = j + 1
            continue
        if line.strip() in CALLOUT_LABELS and (i + 1 >= n or not lines[i + 1].strip()) and i + 2 < n and lines[i + 2].strip():
            j = i + 2
            while j + 1 < n and lines[j + 1].strip():
                j += 1
            yield {"kind": "callout", "start": i + 1, "end": j + 1, "label": line.strip()}
            i = j + 1
            continue
        j = i
        while j + 1 < n and lines[j + 1].strip() and not FENCE.match(lines[j + 1]) \
                and not HEADING.match(lines[j + 1]) and not lines[j + 1].startswith("|"):
            j += 1
        yield {"kind": "prose", "start": i + 1, "end": j + 1}
        i = j + 1


def split_row(line):
    """Cells of one markdown table row."""
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", s)]


def is_separator(line):
    return bool(re.match(r"^\|?[\s:|-]+\|?\s*$", line)) and "-" in line


PREVIEW = re.compile(r"\bpreview\b", re.I)


def product_of(rel_path):
    return rel_path.replace(os.sep, "/").split("/", 1)[0]


def url_of(header, rel_path):
    return header.get("source") or "https://learn.microsoft.com/" + rel_path[:-3]


def moved_candidates(paths, url_or_path, limit=5):
    """Guess where a page that is not saved has moved to. Returns saved paths, best first.

    Learn renames and moves pages, and the saved pages carry no redirect data. This is a
    guess from the last name in the address and the folders, never proof: read the page
    and check that it covers the same subject before using it.
    """
    rel = url_or_path
    if "learn.microsoft.com/" in rel:
        rel = rel.split("learn.microsoft.com/", 1)[1]
    rel = re.sub(r"^[a-z]{2}-[a-z]{2}/", "", rel.split("#")[0].split("?")[0]).strip("/")
    if rel.endswith(".md"):
        rel = rel[:-3]
    segs = rel.split("/")
    name = segs[-1]
    scored = []
    for p in paths:
        pr = p[:-3] if p.endswith(".md") else p
        psegs = pr.split("/")
        pname = psegs[-1]
        if pname == name:
            s = 100
        elif len(name) >= 8 and (pname.startswith(name) or name.startswith(pname) and len(pname) >= 8):
            s = 60
        else:
            continue
        s += 5 * len(set(segs[:-1]) & set(psegs[:-1]))
        if psegs[0] == segs[0]:
            s += 3
        scored.append((-s, pr))
    scored.sort()
    return [pr + ".md" for _, pr in scored[:limit]]


def unescape(s):
    return html.unescape(s)
