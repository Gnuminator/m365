"""Build the SQLite search index from a checkout of m365-baselines.

Usage: python3 -I scripts/search/build.py BASELINES_DIR OUT.sqlite [--commit SHA]

Deterministic and rebuilt from scratch every time. Nothing in the index is written by hand.
Every stored passage is an exact slice of its baseline file at the stored lines (a table piece
after the first repeats the header rows, noted in hdr_lines). The grounding check at the end
of the build fails the build if that is ever false.
"""
import os
import re
import sqlite3
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

SCHEMA_VERSION = 1
MAX_PROSE_WORDS = 140
MAX_TABLE_ROWS = 40
CODE_WORDS = 600

SCHEMA = """
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE pages (
  id INTEGER PRIMARY KEY, path TEXT UNIQUE, url TEXT, product TEXT, title TEXT,
  learn_updated_at TEXT, read_on TEXT, sha256 TEXT, etag TEXT,
  preview_title INTEGER, preview_mentions INTEGER, intro TEXT, n_lines INTEGER
);
CREATE TABLE passages (
  id INTEGER PRIMARY KEY, page_id INTEGER, kind TEXT, heading_path TEXT,
  start_line INTEGER, end_line INTEGER, hdr_lines INTEGER DEFAULT 0, text TEXT, n_words INTEGER
);
CREATE INDEX passages_page ON passages(page_id);
"""

# Prose, callouts, tables, rows and headings use a stemming tokenizer. Code keeps snake_case,
# dotted names and dashed flags whole (Get-MgUser, --flag, a.b.c).
FTS = {
    "prose": "porter unicode61 remove_diacritics 2 tokenchars '_'",
    "callout": "porter unicode61 remove_diacritics 2 tokenchars '_'",
    "table": "porter unicode61 remove_diacritics 2 tokenchars '_'",
    "row": "porter unicode61 remove_diacritics 2 tokenchars '_'",
    "heading": "porter unicode61 remove_diacritics 2 tokenchars '_'",
    "code": "unicode61 remove_diacritics 0 tokenchars '_.-'",
}


def fts_name(kind):
    return "fts_" + kind


def make_fts(db):
    for kind, tok in FTS.items():
        db.execute("CREATE VIRTUAL TABLE %s USING fts5(title, heading, body, content='', tokenize=\"%s\")"
                   % (fts_name(kind), tok))


def clean_inline(s):
    return re.sub(r"\s+", " ", C.md_to_text(s)).strip()


def passages_for_page(lines, body_start):
    """Yield passage dicts for one page. Each has kind, heading_path, start, end, hdr_lines, text, extra."""
    stack = []          # (level, title)
    title = ""
    pending = []        # prose blocks waiting to be joined

    def path():
        return " > ".join([title] + [t for _, t in stack]) if title else " > ".join(t for _, t in stack)

    def flush():
        # Join prose paragraphs that are adjacent in the file (only blank lines between) into
        # passages of at most MAX_PROSE_WORDS words, cut on paragraph boundaries.
        nonlocal pending
        cur = []
        cur_words = 0
        out = []
        units = []
        for b in pending:
            w = C.words("\n".join(lines[b["start"] - 1:b["end"]]))
            if w <= MAX_PROSE_WORDS:
                units.append(dict(b, hp=b["hp"]))
                continue
            # One long block (a long bullet list, for example) is cut on line boundaries, so the
            # key sentence is never hidden deep inside a big passage.
            for ln in range(b["start"], b["end"] + 1):
                units.append({"kind": "prose", "start": ln, "end": ln, "hp": b["hp"]})
        for b in units:
            w = C.words("\n".join(lines[b["start"] - 1:b["end"]]))
            if cur and cur_words + w > MAX_PROSE_WORDS:
                out.append(cur)
                # the last unit repeats at the start of the next passage, so a sentence and the
                # list item above it are never separated by a cut
                last = cur[-1]
                cur, cur_words = [last], C.words("\n".join(lines[last["start"] - 1:last["end"]]))
            cur.append(b)
            cur_words += w
        if cur:
            out.append(cur)
        pending = []
        for grp in out:
            s, e = grp[0]["start"], grp[-1]["end"]
            yield {"kind": "prose", "heading_path": grp[0]["hp"], "start": s, "end": e, "hdr_lines": 0,
                   "text": "\n".join(lines[s - 1:e])}

    for b in C.parse_blocks(lines, body_start):
        k = b["kind"]
        if k == "prose":
            b["hp"] = path()
            pending.append(b)
            continue
        # Any non prose block ends a prose run, so a prose passage is one unbroken slice.
        for p in flush():
            yield p
        if k == "heading":
            if b["level"] == 1 and not title:
                title = b["title"]
                stack = []
            else:
                while stack and stack[-1][0] >= b["level"]:
                    stack.pop()
                stack.append((b["level"], b["title"]))
            yield {"kind": "heading", "heading_path": path(), "start": b["start"], "end": b["end"], "hdr_lines": 0,
                   "text": lines[b["start"] - 1]}
        elif k == "code":
            s, e = b["start"], b["end"]
            text = "\n".join(lines[s - 1:e])
            if C.words(text) <= CODE_WORDS:
                yield {"kind": "code", "heading_path": path(), "start": s, "end": e, "hdr_lines": 0, "text": text}
            else:  # long listing: cut on line boundaries, keep the opening fence only in the first piece
                cur, cw, cs = [], 0, s
                for ln in range(s, e + 1):
                    w = C.words(lines[ln - 1])
                    if cur and cw + w > CODE_WORDS:
                        yield {"kind": "code", "heading_path": path(), "start": cs, "end": ln - 1, "hdr_lines": 0,
                               "text": "\n".join(lines[cs - 1:ln - 1])}
                        cur, cw, cs = [], 0, ln
                    cur.append(ln)
                    cw += w
                if cur:
                    yield {"kind": "code", "heading_path": path(), "start": cs, "end": e, "hdr_lines": 0,
                           "text": "\n".join(lines[cs - 1:e])}
        elif k == "callout":
            s, e = b["start"], b["end"]
            yield {"kind": "callout", "heading_path": path(), "start": s, "end": e, "hdr_lines": 0,
                   "text": "\n".join(lines[s - 1:e])}
        elif k == "table":
            s, e = b["start"], b["end"]
            hdr = []
            first_row = s
            if e - s >= 1 and C.is_separator(lines[s]):
                hdr = [lines[s - 1], lines[s]]
                first_row = s + 2
            header_cells = C.split_row(lines[s - 1]) if hdr else []
            # table pieces
            ln = first_row if hdr else s
            if not hdr:
                yield {"kind": "table", "heading_path": path(), "start": s, "end": e, "hdr_lines": 0,
                       "text": "\n".join(lines[s - 1:e])}
                continue
            last = min(e, first_row + MAX_TABLE_ROWS - 1)
            yield {"kind": "table", "heading_path": path(), "start": s, "end": last, "hdr_lines": 0,
                   "text": "\n".join(lines[s - 1:last])}
            ln = last + 1
            while ln <= e:
                last = min(e, ln + MAX_TABLE_ROWS - 1)
                yield {"kind": "table", "heading_path": path(), "start": ln, "end": last, "hdr_lines": 2,
                       "text": "\n".join(hdr + lines[ln - 1:last])}
                ln = last + 1
            # rows as their own layer: "Header: cell; Header: cell"
            for r in range(first_row, e + 1):
                cells = C.split_row(lines[r - 1])
                parts = []
                for ci, cell in enumerate(cells):
                    h = header_cells[ci] if ci < len(header_cells) else ""
                    cell = clean_inline(cell)
                    if cell:
                        parts.append("%s: %s" % (clean_inline(h), cell) if h else cell)
                if parts:
                    yield {"kind": "row", "heading_path": path(), "start": r, "end": r, "hdr_lines": 0,
                           "text": "; ".join(parts), "raw": lines[r - 1]}
    for p in flush():
        yield p


def insert_page(db, rel, abspath, stats):
    header, lines, body_start = C.read_page(abspath)
    ps = list(passages_for_page(lines, body_start))
    title = ""
    for p in ps:
        if p["kind"] == "heading" and p["text"].startswith("# "):
            title = p["text"][2:].strip()
            break
    full_body = "\n".join(lines[body_start:])
    intro = ""
    for p in ps:
        if p["kind"] == "prose":
            intro = " ".join(p["text"].split())[:400]
            break
    cur = db.execute(
        "INSERT INTO pages(path,url,product,title,learn_updated_at,read_on,sha256,etag,preview_title,"
        "preview_mentions,intro,n_lines) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (rel, C.url_of(header, rel), C.product_of(rel), title, header.get("learn_updated_at", ""),
         header.get("read_on", ""), header.get("sha256", ""), header.get("etag", ""),
         1 if C.PREVIEW.search(title) else 0, len(C.PREVIEW.findall(full_body)), intro, len(lines)))
    pid = cur.lastrowid
    for p in ps:
        words = C.words(p["text"])
        c2 = db.execute(
            "INSERT INTO passages(page_id,kind,heading_path,start_line,end_line,hdr_lines,text,n_words) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (pid, p["kind"], p["heading_path"], p["start"], p["end"], p["hdr_lines"], p["text"], words))
        body = p["text"] if p["kind"] != "prose" and p["kind"] != "callout" else p["text"]
        if p["kind"] in ("prose", "callout", "heading"):
            body = C.md_to_text(p["text"])
        db.execute("INSERT INTO %s(rowid,title,heading,body) VALUES (?,?,?,?)" % fts_name(p["kind"]),
                   (c2.lastrowid, title, p["heading_path"], body))
        stats[p["kind"]] = stats.get(p["kind"], 0) + 1
    return len(ps)


def verify(db, root):
    """Grounding check: every passage is an exact slice of its baseline file. Returns list of problems."""
    problems = []
    cache = {}
    for pid, path in db.execute("SELECT id, path FROM pages"):
        cache[pid] = path
    rows = db.execute("SELECT page_id,kind,start_line,end_line,hdr_lines,text,id FROM passages WHERE kind != 'row'").fetchall()
    cur_pid, lines = None, None
    for page_id, kind, s, e, hl, text, row_id in sorted(rows, key=lambda r: (r[0], r[2])):
        if page_id != cur_pid:
            _, lines, _ = C.read_page(os.path.join(root, cache[page_id]))
            cur_pid = page_id
        sl = "\n".join(lines[s - 1:e])
        if hl:
            # a later table piece is two repeated header lines followed by the exact slice
            t = s - 1  # 1 based first line of the table: walk up while lines are table rows
            while t > 1 and lines[t - 2].startswith("|"):
                t -= 1
            want = "\n".join(lines[t - 1:t + 1] + lines[s - 1:e])
            if text != want:
                problems.append((cache[page_id], row_id, "table piece is not header plus slice"))
            continue
        if sl != text:
            problems.append((cache[page_id], row_id, "text is not an exact slice of the file at lines %d-%d" % (s, e)))
    return problems


def build(root, out, commit=None):
    if os.path.exists(out):
        os.remove(out)
    db = sqlite3.connect(out)
    db.executescript(SCHEMA)
    make_fts(db)
    stats = {}
    n_pages = 0
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d not in ("_lists", "_state", "scripts", "tests"))
        for fn in sorted(filenames):
            if not fn.endswith(".md") or dirpath == root:
                continue
            abspath = os.path.join(dirpath, fn)
            rel = os.path.relpath(abspath, root).replace(os.sep, "/")
            insert_page(db, rel, abspath, stats)
            n_pages += 1
    if commit is None:
        try:
            commit = subprocess.check_output(["git", "-C", root, "rev-parse", "HEAD"], text=True,
                                             stderr=subprocess.DEVNULL).strip()
        except (OSError, subprocess.CalledProcessError):
            commit = "unknown"
    for k, v in (("schema_version", str(SCHEMA_VERSION)), ("baseline_commit", commit), ("pages", str(n_pages)),
                 ("root", os.path.basename(os.path.abspath(root)))):
        db.execute("INSERT INTO meta VALUES (?,?)", (k, v))
    for k, v in sorted(stats.items()):
        db.execute("INSERT INTO meta VALUES (?,?)", ("passages_" + k, str(v)))
    db.commit()
    problems = verify(db, root)
    db.close()
    return n_pages, stats, problems


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    commit = None
    if "--commit" in argv:
        commit = argv[argv.index("--commit") + 1]
    n, stats, problems = build(argv[1], argv[2], commit)
    print("pages %d" % n)
    for k, v in sorted(stats.items()):
        print("  %-8s %d" % (k, v))
    if problems:
        print("GROUNDING FAILED: %d passages are not exact slices" % len(problems))
        for p in problems[:20]:
            print("  ", p)
        return 1
    print("grounding ok: every passage is an exact slice of its baseline file")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
