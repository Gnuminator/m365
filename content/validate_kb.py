#!/usr/bin/env python3
"""Checks knowledge base records in content/kb against the schemas in content/schema.

Usage: python3 content/validate_kb.py [content-dir]

Plain standard library, no packages. It implements the small part of JSON Schema
the schema files use and refuses any keyword it does not know, so a schema can
never pass by accident. On top of the shapes it checks the rules between records
(pins exist, paths are inside the pin, tested means a passing test, and so on).
Written for docs/design/kb-record-format.md.
"""
import datetime
import hashlib
import json
import os
import re
import sys
import unicodedata

EM, EN = chr(0x2014), chr(0x2013)
HERE = os.path.dirname(os.path.abspath(__file__))

# Folder name -> (record type, schema file)
KINDS = {
    "pins": ("source-pin", "source-pin.schema.json"),
    "facts": ("fact", "fact.schema.json"),
    "knowledge": ("knowledge", "knowledge.schema.json"),
    "events": ("change-event", "change-event.schema.json"),
}

def no_duplicate_keys(pairs):
    """JSON keeps the last of two equal keys, so a reader of the raw file and the validator could see different values."""
    keys = [k for k, _ in pairs]
    dup = sorted({k for k in keys if keys.count(k) > 1})
    if dup:
        raise ValueError(f"duplicate key {dup[0]!r}")
    return dict(pairs)


IGNORED = {"$schema", "$id", "title", "description", "$defs"}
KNOWN = IGNORED | {
    "$ref", "type", "const", "enum", "pattern", "minLength", "maxLength", "minimum", "maximum",
    "required", "properties", "additionalProperties", "items", "minItems", "uniqueItems",
    "allOf", "oneOf", "if", "then",
}


class Schemas:
    def __init__(self, schema_dir):
        self.dir = schema_dir
        self.cache = {}

    def load(self, name):
        if name not in self.cache:
            with open(os.path.join(self.dir, name), encoding="utf-8") as f:
                self.cache[name] = json.load(f)
        return self.cache[name]

    def resolve(self, ref, current):
        file_part, _, pointer = ref.partition("#")
        name = file_part or current
        node = self.load(name)
        for part in [p for p in pointer.split("/") if p]:
            node = node[part]
        return node, name


def type_ok(value, t):
    if t == "object":
        return isinstance(value, dict)
    if t == "array":
        return isinstance(value, list)
    if t == "string":
        return isinstance(value, str)
    if t == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if t == "boolean":
        return isinstance(value, bool)
    raise ValueError(f"unsupported type {t}")


def check(value, schema, schemas, current, path="$"):
    """Return a list of error strings for value against schema."""
    errs = []
    for key in schema:
        if key not in KNOWN:
            raise ValueError(f"schema keyword not supported by validate_kb.py: {key}")
    if "$ref" in schema:
        target, name = schemas.resolve(schema["$ref"], current)
        errs += check(value, target, schemas, name, path)
    if "type" in schema and not type_ok(value, schema["type"]):
        return errs + [f"{path}: must be {schema['type']}"]
    if "const" in schema and value != schema["const"]:
        errs.append(f"{path}: must be {schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        errs.append(f"{path}: {value!r} is not one of {schema['enum']}")
    if isinstance(value, str):
        # A "$" also matches before a final newline, so a value that ends in a newline must not slip through an anchored pattern.
        if "pattern" in schema and (not re.search(schema["pattern"], value) or (schema["pattern"].endswith("$") and value.endswith("\n"))):
            errs.append(f"{path}: {value!r} does not match {schema['pattern']}")
        if "minLength" in schema and len(value) < schema["minLength"]:
            errs.append(f"{path}: too short")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errs.append(f"{path}: too long")
    if isinstance(value, int) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errs.append(f"{path}: below {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            errs.append(f"{path}: above {schema['maximum']}")
    if isinstance(value, dict):
        for k in schema.get("required", []):
            if k not in value:
                errs.append(f"{path}: missing {k}")
        props = schema.get("properties", {})
        if schema.get("additionalProperties") is False:
            for k in value:
                if k not in props:
                    errs.append(f"{path}: unknown field {k}")
        for k, sub in props.items():
            if k in value:
                errs += check(value[k], sub, schemas, current, f"{path}.{k}")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            errs.append(f"{path}: needs at least {schema['minItems']} item(s)")
        if schema.get("uniqueItems") and len({json.dumps(v, sort_keys=True) for v in value}) != len(value):
            errs.append(f"{path}: items must be unique")
        if "items" in schema:
            for i, v in enumerate(value):
                errs += check(v, schema["items"], schemas, current, f"{path}[{i}]")
    for sub in schema.get("allOf", []):
        errs += check(value, sub, schemas, current, path)
    if "oneOf" in schema:
        passing = sum(1 for sub in schema["oneOf"] if not check(value, sub, schemas, current, path))
        if passing != 1:
            errs.append(f"{path}: must match exactly one of the allowed shapes (matched {passing})")
    if "if" in schema and not check(value, schema["if"], schemas, current, path):
        errs += check(value, schema.get("then", {}), schemas, current, path)
    return errs


def load_records(kb_dir):
    """Return (records, errors). records: list of dicts with path, sample, rec."""
    records, errs = [], []
    found = []
    for dirpath, dirnames, filenames in os.walk(kb_dir):
        dirnames.sort()
        for name in sorted(filenames):
            if name != ".gitkeep":
                found.append(os.path.join(dirpath, name))
    for path in found:
        rel = os.path.relpath(path, kb_dir)
        parts = rel.split(os.sep)
        sample = len(parts) == 3 and parts[0] == "samples"
        folder = parts[-2] if len(parts) >= 2 else ""
        in_place = (len(parts) == 2 or sample) and folder in KINDS and parts[-1].endswith(".json")
        if not in_place:
            errs.append(
                f"{rel}: is not where a record may live. Records are content/kb/<pins|facts|knowledge|events>/<id>.json "
                "or the same under content/kb/samples/. Nothing else belongs under content/kb"
            )
            continue
        try:
            with open(path, encoding="utf-8") as f:
                raw = f.read()
            rec = json.loads(raw, object_pairs_hook=no_duplicate_keys)
        except (OSError, ValueError) as ex:
            errs.append(f"{rel}: cannot read: {ex}")
            continue
        if EM in raw or EN in raw:
            errs.append(f"{rel}: contains an em or en dash")
        if not isinstance(rec, dict):
            errs.append(f"{rel}: a record must be a JSON object")
            continue
        records.append({"path": path, "rel": rel, "folder": folder, "sample": sample, "rec": rec, "ok": False})
    return records, errs


def clean_path(p):
    """A repo path must be relative, use forward slashes and have no empty, . or .. parts."""
    if not isinstance(p, str) or not p or p.startswith("/") or "\\" in p:
        return False
    return all(part not in ("", ".", "..") for part in p.split("/"))


def is_microsoft_host(url):
    """True for a page on learn.microsoft.com. Anything else is a third-party page: Microsoft docs stay the source of truth."""
    m = re.match(r"https://([^/\s]+)/", str(url))
    return bool(m) and m.group(1).lower() == "learn.microsoft.com"


def source_is_microsoft(src, by_key):
    """A source counts as Microsoft's own when it is a repo pin or a page of a live capture on learn.microsoft.com.
    A source with no pin (an external link) is third-party."""
    if "pin" not in src:
        return False
    cited = by_key.get(("source-pin", src["pin"]))
    if cited and cited["rec"].get("pinKind") == "live-capture":
        return is_microsoft_host(src.get("url", ""))
    return True


def load_scope_fragments(content_dir, records):
    """Path scope fragments: content/kb-pin-scope/<pin id>/<name>.txt, one repo path per line, # comments.

    Each source pin has its own base pathScope in its pin file. A record PR that needs more paths adds a NEW
    fragment file instead of editing the pin file, so two PRs never touch the same file. The effective scope
    of a pin is its pathScope plus every fragment. Returns (extra, errors) with extra = {pin id: [paths]}."""
    extra, errs = {}, []
    root = os.path.join(content_dir, "kb-pin-scope")
    if not os.path.isdir(root):
        return extra, errs
    pins = {r["rec"].get("id"): r["rec"] for r in records if r["folder"] == "pins"}
    for pin_id in sorted(os.listdir(root)):
        pdir = os.path.join(root, pin_id)
        if not os.path.isdir(pdir):
            errs.append(f"kb-pin-scope/{pin_id}: only folders named after a pin id belong here")
            continue
        pin = pins.get(pin_id)
        if pin is None:
            errs.append(f"kb-pin-scope/{pin_id}: no source pin with this id")
            continue
        if pin.get("pinKind") == "live-capture":
            errs.append(f"kb-pin-scope/{pin_id}: a live capture pins one file and takes no scope fragments")
            continue
        for name in sorted(os.listdir(pdir)):
            rel = f"kb-pin-scope/{pin_id}/{name}"
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*\.txt", name):
                errs.append(f"{rel}: fragment files are plain names ending in .txt")
                continue
            try:
                with open(os.path.join(pdir, name), encoding="utf-8") as f:
                    raw = f.read()
            except (OSError, ValueError) as ex:
                errs.append(f"{rel}: cannot read: {ex}")
                continue
            if EM in raw or EN in raw:
                errs.append(f"{rel}: contains an em or en dash")
            paths = [ln.strip() for ln in raw.splitlines() if ln.strip() and not ln.strip().startswith("#")]
            if not paths:
                errs.append(f"{rel}: holds no paths")
            for p in paths:
                if not clean_path(p):
                    errs.append(f"{rel}: path {p!r} must be a plain relative path with no .. or . parts")
                else:
                    extra.setdefault(pin_id, []).append(p)
    return extra, errs


def relations(records, schemas, extra_scope=None):
    """Rules between records. Returns a list of error strings."""
    extra_scope = extra_scope or {}
    errs = []
    by_key = {}
    for r in records:
        rec = r["rec"]
        t_, i_ = rec.get("type"), rec.get("id")
        if not (isinstance(t_, str) and isinstance(i_, str)):
            continue
        if (t_, i_) in by_key:
            errs.append(f"{r['rel']}: id {i_} is already used by {by_key[(t_, i_)]['rel']}")
        by_key[(t_, i_)] = r

    def target(ref, from_r, label):
        t, _, i = ref.partition("/")
        hit = by_key.get((t, i))
        if hit is None:
            errs.append(f"{from_r['rel']}: {label} points at {ref}, which does not exist")
        elif hit["sample"] and not from_r["sample"]:
            errs.append(f"{from_r['rel']}: {label} points at sample record {ref}; real records may not use samples")
        return hit

    def check_pin(from_r, pin_id, path, label):
        hit = target(f"source-pin/{pin_id}", from_r, label)
        if hit is None:
            return
        pin = hit["rec"]
        if path is None:
            return
        if not clean_path(path):
            errs.append(f"{from_r['rel']}: {label} path {path!r} must be a plain relative path with no .. or . parts")
        elif not any(path == p.rstrip("/") or path.startswith(p.rstrip("/") + "/") for p in list(pin.get("pathScope", [])) + extra_scope.get(pin.get("id"), [])):
            errs.append(f"{from_r['rel']}: {label} path {path} is outside the pin's pathScope")

    def check_source(from_r, src, label, allow_external):
        if "pin" in src:
            check_pin(from_r, src["pin"], src.get("path"), label)
            cited = by_key.get(("source-pin", src["pin"]))
            if cited and cited["rec"].get("pinKind") == "live-capture":
                if from_r["rec"].get("type") == "fact":
                    errs.append(f"{from_r['rel']}: {label} cites live capture {src['pin']}. Facts (the script-extracted layer) stay repo-only; only knowledge records may cite a live capture")
                else:
                    def page_key(u):
                        u = re.split(r"[?#]", str(u))[0].rstrip("/").lower()
                        return u.replace("learn.microsoft.com/en-us/", "learn.microsoft.com/")
                    pages = {page_key(p.get("url", "")) for p in cited["rec"].get("pages", [])}
                    if page_key(src.get("url", "")) not in pages:
                        errs.append(f"{from_r['rel']}: {label} url {src.get('url')} is not one of the pages listed in live capture {src['pin']}")
        elif "external" in src and not allow_external:
            errs.append(f"{from_r['rel']}: {label} uses an external source, which is not allowed here")

    for r in records:
        if not r["ok"]:
            continue  # shape errors are already reported; relation checks need a valid shape
        rec, rel = r["rec"], r["rel"]
        want_type, _ = KINDS[r["folder"]]
        base = os.path.splitext(os.path.basename(r["path"]))[0]
        if rec.get("type") != want_type:
            errs.append(f"{rel}: type must be {want_type} for this folder")
        if rec.get("id") != base:
            errs.append(f"{rel}: id must equal the file name")
        if rec.get("type") == "source-pin":
            for p in rec.get("pathScope", []):
                if not clean_path(p.rstrip("/")):
                    errs.append(f"{rel}: pathScope entry {p!r} must be a plain relative path with no .. or . parts")
        if r["sample"] and rec.get("sample") is not True:
            errs.append(f"{rel}: records under samples must have \"sample\": true")
        if not r["sample"] and "sample" in rec:
            errs.append(f"{rel}: only records under samples may have the sample field")
        if "created" in rec and "updated" in rec and rec["updated"] < rec["created"]:
            errs.append(f"{rel}: updated is before created")

        t = rec.get("type")
        if t == "source-pin":
            if not r["sample"] and set(rec.get("commit", "")) == {"0"}:
                errs.append(f"{rel}: a real pin needs a real commit id")
            capture = rec.get("pinKind") == "live-capture"
            for k in ("repo", "branch", "commit", "retrieved", "lastSeenLive") if not capture else ():
                if k not in rec:
                    errs.append(f"{rel}: missing {k}. A pin without pinKind live-capture is a repo pin and needs it")
            for k in ("repo", "branch", "commit", "retrieved", "lastSeenLive") if capture else ():
                if k in rec:
                    errs.append(f"{rel}: a live capture has no {k}. Remove it or make this a repo pin")
            if not capture:
                for k in ("pages", "fetchedAt", "sha256"):
                    if k in rec:
                        errs.append(f"{rel}: {k} belongs to live captures only, set pinKind to live-capture")
            if capture:
                scope = rec.get("pathScope", [])
                if len(scope) != 1:
                    errs.append(f"{rel}: a live capture pins exactly one file, so pathScope must have one entry")
                elif scope[0].endswith("/") or "." not in os.path.basename(scope[0]):
                    errs.append(f"{rel}: a live capture pins one file, not a folder. pathScope entry {scope[0]!r} must name the file")
                if rec.get("licence") != "not-yet-known" or rec.get("licenceCheck") != "assumption":
                    errs.append(f"{rel}: a live capture is page text with no licence we have read. Set licence to not-yet-known and licenceCheck to assumption")
                if "not for republication" not in str(rec.get("attribution", {}).get("credit", "")).lower():
                    errs.append(f"{rel}: the credit of a live capture must say the text is private and not for republication")
                for j, pg in enumerate(rec.get("pages", [])):
                    pub = pg.get("publisher")
                    if is_microsoft_host(pg.get("url", "")):
                        if pub not in (None, "microsoft-learn"):
                            errs.append(f"{rel}: pages[{j}] is on learn.microsoft.com, so publisher must be microsoft-learn or absent")
                    elif pub in (None, "microsoft-learn"):
                        errs.append(f"{rel}: pages[{j}] is not on learn.microsoft.com. Set publisher to who publishes it (not microsoft-learn), so it is shown as third-party")
                if not r["sample"] and set(rec.get("sha256", "")) == {"0"}:
                    errs.append(f"{rel}: a real live capture needs the real SHA-256 of the stored text")
                if isinstance(rec.get("fetchedAt"), str) and rec["fetchedAt"] > (datetime.date.today() + datetime.timedelta(days=1)).isoformat():
                    errs.append(f"{rel}: fetchedAt {rec['fetchedAt']} is in the future")
            seen, got = rec.get("lastSeenLive"), rec.get("retrieved")
            if isinstance(seen, str) and isinstance(got, str) and seen < got:
                errs.append(f"{rel}: lastSeenLive is before retrieved, but reading the repo is a sighting")
        elif t == "fact":
            src = rec.get("source", {})
            if "pin" not in src:
                errs.append(f"{rel}: a fact must come from a pinned repo file, not an external link")
            check_source(r, src, "source", False)
            if "supersededBy" in rec:
                target(rec["supersededBy"], r, "supersededBy")
        elif t == "knowledge":
            label = rec.get("trust", {}).get("label")
            for i, src in enumerate(rec.get("sources", [])):
                check_source(r, src, f"sources[{i}]", label in ("unverified", "community"))
            for ref in rec.get("basedOn", []):
                target(ref, r, "basedOn")
            for ref in rec.get("related", []):
                target(ref, r, "related")
            if "overview" in rec and rec.get("kind") != "overview":
                errs.append(f"{rel}: the overview block is only for records of kind overview")
            if isinstance(rec.get("overview"), dict):
                lc = rec["overview"].get("asOf", {}).get("liveCheck", {})
                if isinstance(lc, dict) and lc.get("status") == "checked" and isinstance(lc.get("checkedBy"), dict):
                    by = lc["checkedBy"].get("ref", "")
                    for au in rec.get("authors", []):
                        if norm_ref(au.get("ref", "")) == norm_ref(by) or (session_ids(au.get("ref", "")) & session_ids(by)):
                            errs.append(f"{rel}: overview live check checkedBy is also an author. The live check needs someone who did not write the record")
                            break
                    if isinstance(lc.get("date"), str) and lc["date"] > (datetime.date.today() + datetime.timedelta(days=1)).isoformat():
                        errs.append(f"{rel}: overview live check date {lc['date']} is in the future")
                for j, alt in enumerate(rec["overview"].get("alternatives", [])):
                    ref = alt.get("record") if isinstance(alt, dict) else None
                    if ref is not None:
                        target(ref, r, f"overview.alternatives[{j}].record")
                        if ref not in rec.get("related", []):
                            errs.append(f"{rel}: overview.alternatives[{j}].record {ref} must also be listed in related")
                for j, pit in enumerate(rec["overview"].get("pitfalls", [])):
                    ref = pit.get("record") if isinstance(pit, dict) else None
                    if ref is not None:
                        target(ref, r, f"overview.pitfalls[{j}].record")
                        if ref not in rec.get("related", []):
                            errs.append(f"{rel}: overview.pitfalls[{j}].record {ref} must also be listed in related")
            if label in VERIFIED_LABELS and rec.get("sources") and not any(source_is_microsoft(x, by_key) for x in rec["sources"]):
                errs.append(f"{rel}: {label} needs at least one Microsoft source (a repo pin or a learn.microsoft.com page). Third-party pages may sit beside a Microsoft source, but cannot carry a checked record alone")
            if label == "tested-in-tenant" and not any(x.get("result") == "pass" for x in rec.get("tests", [])):
                errs.append(f"{rel}: tested-in-tenant needs at least one test with result pass")
            trust = rec.get("trust", {})
            if "checkedOn" in trust and "nextReview" in trust and trust["nextReview"] <= trust["checkedOn"]:
                errs.append(f"{rel}: nextReview must be after checkedOn")
        elif t == "change-event":
            if "pin" in rec:
                check_pin(r, rec["pin"].get("pin"), rec["pin"].get("path"), "pin")
            for ref in rec.get("affects", []):
                target(ref, r, "affects")
            cb = rec.get("confirmedBy")
            if cb:
                check_source(r, cb, "confirmedBy", True)
                ext = cb.get("external")
                if ext and ext.get("publisher") != "microsoft-learn":
                    errs.append(f"{rel}: confirmedBy must be an official Microsoft docs source (a pin, or microsoft-learn)")
    errs += cycle_errors(records, by_key)
    return errs


REGISTRY_FILE = os.path.join("registry", "sources.json")


def validate_registry(content_dir, schemas):
    """Check content/registry/sources.json against source-registry.schema.json, if the file exists.
    A missing file is not an error. Rules on top of the shape: ids are unique, and the alarm gap is larger than the normal gap."""
    path = os.path.join(content_dir, REGISTRY_FILE)
    rel = REGISTRY_FILE.replace(os.sep, "/")
    if not os.path.exists(path):
        return []
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as e:
        return [f"{rel}: cannot read: {e}"]
    schema_file = "source-registry.schema.json"
    shape = check(data, schemas.load(schema_file), schemas, schema_file)
    errs = [f"{rel}: {e}" for e in shape]
    if shape:
        return errs  # rules between entries need a valid shape
    seen = set()
    for s in data["sources"]:
        if s["id"] in seen:
            errs.append(f"{rel}: source id {s['id']} is used twice")
        seen.add(s["id"])
        if s["alarmGapDays"] <= s["normalGapDays"]:
            errs.append(f"{rel}: source {s['id']}: alarmGapDays must be larger than normalGapDays")
    return errs


SERVICES_FILE = os.path.join("vocab", "services.json")
SERVICE_KEYS = ["id", "name", "family", "parent", "status", "firstSource", "comment"]
SERVICE_STATUSES = ["active", "retired"]


def validate_services_vocab(content_dir):
    """Check content/vocab/services.json. Returns (set of service ids, errors).
    The file must exist. Rules: every entry has exactly the keys in SERVICE_KEYS, ids are lowercase
    words joined by hyphens and unique, status is active or retired, a parent names another id in the
    list, and firstSource is an https address."""
    rel = SERVICES_FILE.replace(os.sep, "/")
    path = os.path.join(content_dir, SERVICES_FILE)
    try:
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        data = json.loads(raw)
    except (OSError, ValueError) as e:
        return set(), [f"{rel}: cannot read: {e}"]
    errs = []
    if EM in raw or EN in raw:
        errs.append(f"{rel}: contains an em or en dash")
    entries = data.get("services") if isinstance(data, dict) else None
    if not isinstance(entries, list) or not entries:
        return set(), errs + [f"{rel}: needs a non-empty list under the key services"]
    ids = set()
    for i, s in enumerate(entries):
        where = f"{rel}: entry {i}"
        if not isinstance(s, dict):
            errs.append(f"{where}: must be an object")
            continue
        missing = [k for k in SERVICE_KEYS if k not in s]
        extra = [k for k in s if k not in SERVICE_KEYS]
        if missing or extra:
            errs.append(f"{where}: keys must be exactly {SERVICE_KEYS} (missing {missing}, unknown {extra})")
            continue
        sid = s["id"]
        if not (isinstance(sid, str) and re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", sid)):
            errs.append(f"{where}: id must be lowercase words joined by hyphens")
            continue
        where = f"{rel}: service {sid}"
        if sid in ids:
            errs.append(f"{where}: id is used twice")
        ids.add(sid)
        if s["status"] not in SERVICE_STATUSES:
            errs.append(f"{where}: status must be one of {SERVICE_STATUSES}")
        for k in ("name", "family", "comment"):
            if not (isinstance(s[k], str) and s[k].strip()):
                errs.append(f"{where}: {k} must be a non-empty text")
        if not (isinstance(s["firstSource"], str) and s["firstSource"].startswith("https://")):
            errs.append(f"{where}: firstSource must be an https address")
    for s in entries:
        if isinstance(s, dict) and isinstance(s.get("id"), str) and s.get("parent") is not None:
            if s["parent"] not in ids or s["parent"] == s["id"]:
                errs.append(f"{rel}: service {s['id']}: parent {s['parent']!r} is not another id in the list")
    return ids, errs


def service_errors(records, service_ids):
    """Every `services` value of a record must be an id in the vocabulary."""
    errs = []
    for r in records:
        values = r["rec"].get("services")
        if not isinstance(values, list):
            continue
        for v in values:
            if isinstance(v, str) and v not in service_ids:
                errs.append(f"{r['rel']}: service {v!r} is not in content/vocab/services.json")
    return errs


AUDIT_DIR = "audits"
AUDIT_SCHEMA = "audit.schema.json"
JUDGMENTS = ["wrong", "misleading", "unsupported", "overstated label", "minor", "cannot-verify", "ok"]


def load_audits(content_dir):
    """Read content/audits/*.json. Returns (audits, errors). audits: list of dicts with rel, path and the parsed data.
    A missing folder is not an error. Nothing but <id>.json (and .gitkeep) may live there."""
    folder = os.path.join(content_dir, AUDIT_DIR)
    if not os.path.isdir(folder):
        return [], []
    audits, errs = [], []
    for name in sorted(os.listdir(folder)):
        rel = f"{AUDIT_DIR}/{name}"
        path = os.path.join(folder, name)
        if name == ".gitkeep":
            continue
        if not name.endswith(".json") or not os.path.isfile(path):
            errs.append(f"{rel}: is not where an audit may live. Audits are content/audits/<id>.json, nothing else belongs there")
            continue
        try:
            with open(path, encoding="utf-8") as f:
                raw = f.read()
            data = json.loads(raw, object_pairs_hook=no_duplicate_keys)
        except (OSError, ValueError) as ex:
            errs.append(f"{rel}: cannot read: {ex}")
            continue
        if EM in raw or EN in raw:
            errs.append(f"{rel}: contains an em or en dash")
        if not isinstance(data, dict):
            errs.append(f"{rel}: an audit must be a JSON object")
            continue
        audits.append({"rel": rel, "path": path, "data": data, "ok": False})
    return audits, errs


def validate_audits(content_dir, schemas, records):
    """Check the audit ledger entries against audit.schema.json, then the rules between an audit and the records it names.
    Returns (audits, errors). Rules: id equals the file name, every audited record exists, no record is audited twice,
    a record is not both audited and listed as not audited, the sample is not larger than the batch, and the auditor
    is not listed as an author of any audited record."""
    audits, errs = load_audits(content_dir)
    by_key = {(r["rec"].get("type"), r["rec"].get("id")): r for r in records if r["ok"]}
    for a in audits:
        shape = check(a["data"], schemas.load(AUDIT_SCHEMA), schemas, AUDIT_SCHEMA)
        errs += [f"{a['rel']}: {e}" for e in shape]
        if shape:
            continue  # the rules below need a valid shape
        a["ok"] = True
        data, rel = a["data"], a["rel"]
        if data["id"] != os.path.splitext(os.path.basename(a["path"]))[0]:
            errs.append(f"{rel}: id must equal the file name")
        refs = [e["record"] for e in data["records"]]
        for ref in sorted({r for r in refs if refs.count(r) > 1}):
            errs.append(f"{rel}: {ref} is audited more than once")
        if len(set(refs)) > data["batchSize"]:
            errs.append(f"{rel}: {len(set(refs))} records audited but batchSize is {data['batchSize']}")
        for ref in data.get("notAudited", []):
            if ref in refs:
                errs.append(f"{rel}: {ref} is both audited and listed as not audited")
            elif ref not in {f"{t}/{i}" for t, i in by_key}:
                errs.append(f"{rel}: notAudited points at {ref}, which does not exist")
        auditor = data["auditor"]["ref"].strip().lower()
        for ref in sorted(set(refs)):
            t, _, i = ref.partition("/")
            hit = by_key.get((t, i))
            if hit is None:
                errs.append(f"{rel}: audited record {ref} does not exist")
                continue
            for author in hit["rec"].get("authors", []):
                if author.get("ref", "").strip().lower() == auditor:
                    errs.append(f"{rel}: the auditor ({data['auditor']['ref']}) is listed as an author of {ref}; an author may not audit its own record")
    return audits, errs


VERIFIED_LABELS = ("checked-against-docs", "tested-in-tenant")
SESSION_ID = re.compile(r"session_[A-Za-z0-9]{10,}")


def clean_ref(ref):
    """NFKC, then drop invisible and control characters (zero width and the like), so they cannot split a name or an id."""
    text = unicodedata.normalize("NFKC", str(ref))
    return "".join(c for c in text if unicodedata.category(c)[0] != "C")


def norm_ref(ref):
    """Compare who-is-who without being fooled by case, spacing, invisible or look-alike characters."""
    return " ".join(clean_ref(ref).casefold().split())


def squash(ref):
    """Letters and digits only, lower case. Used to see whether one ref contains another's session id."""
    return re.sub(r"[^a-z0-9]", "", clean_ref(ref).casefold())


def session_ids(ref):
    return {m.group(0).lower() for m in SESSION_ID.finditer(clean_ref(ref))}


def record_hash(rec):
    """Hash of what a checker reads: the record without its trust block, update date and status, but with its tests and the tenant evidence in trust."""
    body = {k: v for k, v in rec.items() if k not in ("trust", "updated", "status")}
    trust = rec.get("trust", {}) if isinstance(rec.get("trust"), dict) else {}
    for key in ("tenantRef", "uiNote"):  # the tenant evidence is part of what an auditor vouches for
        if key in trust:
            body["trust." + key] = trust[key]
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode()).hexdigest()


DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def verified_errors(records, audits):
    """The rule from decision 0021: a knowledge record may carry checked-against-docs or tested-in-tenant only when
    (1) checkedBy is a human login or an agent session id, not a script, and is none of the record's authors
    (compared by name and by session id), and (2) the audit ledger (content/audits) holds an entry for the record,
    judged ok, written by that same checker, recommending the label, dated on or before checkedOn, and not older
    than the record's last change. If the newest audit of the record is not ok, the label fails too.
    Assumption: a session id in a ref is self reported. The rule cannot see who really wrote what; the independent PR review does."""
    errs = []
    ledger = {}
    for a in audits:
        if not a["ok"]:
            continue
        for e in a["data"]["records"]:
            ledger.setdefault(e["record"], []).append((a["data"], e))
    for r in records:
        rec = r["rec"]
        if not r["ok"] or rec.get("type") != "knowledge":
            continue
        trust = rec.get("trust", {})
        label = trust.get("label")
        if label not in VERIFIED_LABELS:
            continue
        rel, who = r["rel"], rec.get("id")
        by = trust.get("checkedBy")
        if not isinstance(by, dict):
            continue  # the schema already demands checkedBy for these labels
        kind, ref = by.get("kind"), by.get("ref", "")
        author_squash = [squash(au.get("ref", "")) for au in rec.get("authors", [])]
        checker_ids = {squash(i.split("_", 1)[1]) for i in session_ids(ref)}
        if any(cid and cid in a for cid in checker_ids for a in author_squash):
            errs.append(f"{rel}: checkedBy's session id appears in an author's ref, even if not written session_<id>. {label} needs a different session")
        if kind == "script":
            errs.append(f"{rel}: a script cannot check a record. {label} needs a human or an agent session as checkedBy")
            continue
        if kind == "agent" and not session_ids(ref):
            errs.append(f"{rel}: checkedBy is an agent, so its ref must contain the full session id written session_<id>")
        authors = rec.get("authors", [])
        author_ids = set()
        for au in authors:
            author_ids |= session_ids(au.get("ref", ""))
            if norm_ref(au.get("ref", "")) == norm_ref(ref):
                errs.append(f"{rel}: checkedBy is also an author. {label} needs a checker who did not write the record")
        shared = session_ids(ref) & author_ids
        if shared:
            errs.append(f"{rel}: checkedBy shares session id {sorted(shared)[0]} with an author. {label} needs a different session")
        # An author's id hidden inside a longer ref (a letter added, a break inserted) is still that author.
        if any(squash(i) in squash(ref) or squash(ref) in squash(i) for i in author_ids if squash(ref)):
            errs.append(f"{rel}: checkedBy contains an author's session id. {label} needs a different session")
        if not ref.isascii():
            errs.append(f"{rel}: checkedBy must be plain ASCII, so look-alike letters cannot pass for another name")
        if not all(str(au.get("ref", "")).isascii() for au in authors):
            errs.append(f"{rel}: an author ref is not plain ASCII, so it cannot be compared with the checker. Rewrite it in ASCII before the record is labelled")
        # Any id-like token (letters and digits mixed, 10 or more) in an author ref must not appear in the checker's ref, session prefix or not.
        for au in authors:
            for tok in re.findall(r"[A-Za-z0-9]{10,}", clean_ref(au.get("ref", ""))):
                if re.search(r"[0-9]", tok) and re.search(r"[A-Za-z]", tok) and squash(tok.split("session_")[-1]) in squash(ref):
                    errs.append(f"{rel}: checkedBy contains the id-like text {tok!r} from an author's ref. {label} needs a different session")
                    break
        entries = ledger.get(f"knowledge/{who}", [])
        if not entries:
            errs.append(f"{rel}: {label} needs an audit ledger entry (content/audits) naming knowledge/{who}, and there is none")
            continue
        newest = max(d["date"] for d, _ in entries)
        latest = [(d, e) for d, e in entries if d["date"] == newest]
        bad = [e["judgment"] for _, e in latest if e["judgment"] != "ok"]
        if bad:
            errs.append(f"{rel}: the newest audit ({newest}) of this record judged it {bad[0]}, not ok, so {label} does not stand")
            continue
        wanted = {"checked-against-docs": ("checked-against-docs", "tested-in-tenant"), "tested-in-tenant": ("tested-in-tenant",)}[label]
        match = [
            (d, e) for d, e in latest
            if norm_ref(d["auditor"]["ref"]) == norm_ref(ref) and e.get("recommendedLabel") in wanted
        ]
        if not match:
            errs.append(
                f"{rel}: no ledger entry dated {newest} where the auditor is the checkedBy ({ref}) and recommendedLabel is "
                f"{' or '.join(wanted)}. The checker must have audited this record and recommended the label"
            )
            continue
        d, e = match[0]
        if any(norm_ref(au.get("ref", "")) == norm_ref(d["auditor"]["ref"]) for au in authors):
            errs.append(f"{rel}: the audit's auditor is also an author")
        if e.get("recordSha256") != record_hash(rec):
            errs.append(f"{rel}: the audit entry's recordSha256 does not match the record as it is now. The record changed after the audit, or the hash is missing. Audit it again")
        parsed = {}
        for what, value in (("audit date", d["date"]), ("checkedOn", trust.get("checkedOn", "")), ("updated", rec.get("updated", "")), ("nextReview", trust.get("nextReview", ""))):
            try:
                if not DATE.fullmatch(str(value)):
                    raise ValueError
                parsed[what] = datetime.date.fromisoformat(value)
            except ValueError:
                errs.append(f"{rel}: {what} {value!r} is not a real YYYY-MM-DD date")
        if len(parsed) == 4:
            if parsed["checkedOn"] > datetime.date.today() + datetime.timedelta(days=1):
                errs.append(f"{rel}: checkedOn {trust['checkedOn']} is in the future")
            if parsed["audit date"] > datetime.date.today() + datetime.timedelta(days=1):
                errs.append(f"{rel}: the audit date {d['date']} is in the future")
            try:
                limit = parsed["checkedOn"] + datetime.timedelta(days=rec.get("reviewEveryDays", 0))
            except OverflowError:
                limit = datetime.date.max
            if parsed["nextReview"] > limit:
                errs.append(f"{rel}: nextReview {trust['nextReview']} is later than checkedOn plus reviewEveryDays ({limit})")
        if d["date"] > trust.get("checkedOn", ""):
            errs.append(f"{rel}: checkedOn ({trust.get('checkedOn')}) is before the audit it rests on ({d['date']})")
        if rec.get("updated", "") > d["date"]:
            errs.append(f"{rel}: the record changed ({rec.get('updated')}) after the audit it rests on ({d['date']}). Audit it again")
    return errs


def audit_counts(audits):
    """How many audited records got each judgment, over all valid audits. Returns a list of (judgment, count) in the procedure's order."""
    counts = {j: 0 for j in JUDGMENTS}
    for a in audits:
        if a["ok"]:
            for e in a["data"]["records"]:
                counts[e["judgment"]] += 1
    return [(j, counts[j]) for j in JUDGMENTS]


def edges_of(rec):
    """The directed references a record makes that must never loop: basedOn and supersededBy."""
    out = [(("fact", ref.partition("/")[2]), "basedOn") for ref in rec.get("basedOn", []) if ref.startswith("fact/")]
    sup = rec.get("supersededBy")
    if isinstance(sup, str):
        t, _, i = sup.partition("/")
        out.append(((t, i), "supersededBy"))
    return out


def cycle_errors(records, by_key):
    """Report every cycle in the basedOn and supersededBy graph, once each, in a stable order."""
    graph = {}
    for key, r in by_key.items():
        if r["ok"]:
            graph[key] = [(dst, why) for dst, why in edges_of(r["rec"]) if dst in by_key]
    errs = []
    seen_cycles = set()
    state = {}  # key -> 1 while on the current path, 2 once finished

    def visit(start):
        stack = [(start, iter(sorted(graph.get(start, []), key=lambda e: e[0])))]
        path = [start]
        state[start] = 1
        while stack:
            node, it = stack[-1]
            nxt = next(it, None)
            if nxt is None:
                state[node] = 2
                stack.pop()
                path.pop()
                continue
            dst, _why = nxt
            if state.get(dst) == 1:
                cycle = path[path.index(dst):]
                low = min(range(len(cycle)), key=lambda k: cycle[k])
                canon = tuple(cycle[low:] + cycle[:low])
                if canon not in seen_cycles:
                    seen_cycles.add(canon)
                    names = " -> ".join(f"{t}/{i}" for t, i in canon + (canon[0],))
                    errs.append(f"{by_key[canon[0]]['rel']}: reference cycle through basedOn or supersededBy: {names}")
            elif state.get(dst) is None and dst in graph:
                state[dst] = 1
                path.append(dst)
                stack.append((dst, iter(sorted(graph[dst], key=lambda e: e[0]))))

    for key in sorted(graph):
        if state.get(key) is None:
            visit(key)
    return errs


def orphan_facts(records):
    """Real facts that nothing builds on and nothing cites. A count for the report, never an error."""
    facts = {}
    used = set()
    for r in records:
        if not r["ok"] or r["sample"]:
            continue
        rec = r["rec"]
        if rec.get("type") == "fact":
            facts[rec["id"]] = r
        refs = list(rec.get("basedOn", [])) + list(rec.get("related", [])) + list(rec.get("affects", []))
        if isinstance(rec.get("supersededBy"), str):
            refs.append(rec["supersededBy"])
        for ref in refs:
            t, _, i = ref.partition("/")
            if t == "fact":
                used.add(i)
    return sorted(i for i in facts if i not in used)


def validate_tree(content_dir, notes=None):
    """Validate every record under content_dir/kb. Returns (count, errors).
    If notes is a list, report lines that are not errors (the orphan fact count) are added to it."""
    schemas = Schemas(os.path.join(content_dir, "schema"))
    records, errs = load_records(os.path.join(content_dir, "kb"))
    for r in records:
        schema_file = KINDS[r["folder"]][1]
        shape = check(r["rec"], schemas.load(schema_file), schemas, schema_file)
        r["ok"] = not shape
        errs += [f"{r['rel']}: {e}" for e in shape]
    extra_scope, scope_errs = load_scope_fragments(content_dir, records)
    errs += scope_errs
    errs += relations(records, schemas, extra_scope)
    errs += validate_registry(content_dir, schemas)
    service_ids, vocab_errs = validate_services_vocab(content_dir)
    errs += vocab_errs
    if service_ids:
        errs += service_errors(records, service_ids)
    audits, audit_errs = validate_audits(content_dir, schemas, records)
    errs += audit_errs
    errs += verified_errors(records, audits)
    if notes is not None:
        facts = sum(1 for r in records if r["ok"] and not r["sample"] and r["rec"].get("type") == "fact")
        notes.append(f"orphan facts (nothing builds on them or cites them): {len(orphan_facts(records))} of {facts}")
        valid = [a for a in audits if a["ok"]]
        if valid:
            total = sum(n for _, n in audit_counts(valid))
            notes.append(
                f"audits: {len(valid)} audit(s), {total} judgment(s): "
                + ", ".join(f"{j} {n}" for j, n in audit_counts(valid) if n)
            )
    return len(records), errs


def main(argv):
    content_dir = argv[1] if len(argv) > 1 else HERE
    notes = []
    count, errs = validate_tree(content_dir, notes)
    if errs:
        print("\n".join(errs))
        print(f"{len(errs)} problem(s) in {count} knowledge base record(s)")
        return 1
    print(f"all {count} knowledge base records valid")
    print("\n".join(notes))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
