#!/usr/bin/env python3
"""Checks content/rooms/*.json against docs/engine.md plus our content rules.
Usage: python3 content/validate.py"""
import json, glob, os, sys, re

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rooms")
errs = []
index = {r["id"]: r for r in json.load(open(os.path.join(root, "index.json")))["rooms"]}

for path in sorted(glob.glob(os.path.join(root, "*.json"))):
    name = os.path.basename(path)[:-5]
    if name == "index":
        continue
    raw = open(path, encoding="utf-8").read()
    r = json.loads(raw)
    e = lambda m: errs.append(f"{name}: {m}")
    if "—" in raw or "–" in raw: e("contains an em or en dash")
    if r["id"] != name: e("id does not match file name")
    if name not in index: e("missing from index.json")
    elif index[name]["puzzleCount"] != len(r["puzzles"]): e("index puzzleCount is wrong")
    for k in ("title", "difficulty", "skills", "intro", "outro", "takeaways", "puzzles"):
        if k not in r: e(f"missing {k}")
    seen = set()
    for p in r["puzzles"]:
        pid = p["id"]
        if pid in seen: e(f"duplicate puzzle id {pid}")
        seen.add(pid)
        for k in ("type", "title", "story", "prompt", "reward", "hints", "explanation"):
            if k not in p: e(f"{pid}: missing {k}")
        if len(p.get("hints", [])) < 2: e(f"{pid}: needs at least 2 hints")
        t = p["type"]
        if t == "choice":
            n = len(p["options"]); a = p["answer"]
            for i in (a if isinstance(a, list) else [a]):
                if not 0 <= i < n: e(f"{pid}: answer index out of range")
            if "optionFeedback" in p and len(p["optionFeedback"]) != n: e(f"{pid}: optionFeedback length")
        elif t == "command":
            for rx in p["accepts"]:
                re.compile(rx)
        elif t == "dragdrop":
            items = {i["id"] for i in p["items"]}; tg = {x["id"] for x in p["targets"]}
            if set(p["answer"]) != tg: e(f"{pid}: answer must cover every target")
            if not set(p["answer"].values()) <= items: e(f"{pid}: answer uses unknown item")
            if len(set(p["answer"].values())) != len(p["answer"]): e(f"{pid}: item used twice")
        elif t == "misconfig":
            if not all(1 <= n <= len(p["lines"]) for n in p["issues"]): e(f"{pid}: issue line out of range")
        else:
            e(f"{pid}: unknown type {t}")
    print(f"checked {name}: {len(r['puzzles'])} puzzles")

if errs:
    print("\n".join(errs)); sys.exit(1)
print("all rooms valid")
