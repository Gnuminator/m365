#!/usr/bin/env python3
"""Extract Microsoft Graph facts for the knowledge base (layer 1, no opinion).

Reads two pinned sources and writes fact records into content/kb/facts/:

  * operations (method and path) from the Graph OpenAPI file in
    microsoftgraph/msgraph-metadata (pin msgraph-metadata-060cc9c1)
  * the permissions for each operation from permissions/new/permissions.json in
    microsoftgraph/microsoft-graph-devx-content (pin graph-devx-content-787294)
  * enum values from the OpenAPI schemas

Plain standard library, no packages. The OpenAPI file is 45 MB, so it is read
line by line with a small scanner that only understands the layout of that file
(two space indents for paths, four for methods). If the layout changes the
scanner finds nothing for a path and the script reports it, it never guesses.

Usage:
  python3 scripts/kb/extract_graph.py --openapi PATH --permissions PATH \
      --openapi-commit SHA --out content/kb/facts --today YYYY-MM-DD

The commits must be the ones in the two pin records (content/kb/pins/). The
script does not check that, the validator checks the pin ids exist.
"""
import argparse
import hashlib
import json
import os
import re
import sys

VERSION = "extract_graph.py v1"
METHODS = ("get", "post", "patch", "put", "delete")

# Slice 1: which operations and enums to extract. Reviewed by hand, see issue 93.
OPERATION_SCOPES = (
    # (regular expression the whole path must match, services). $count paths are always left out.
    (r"/identity/conditionalAccess/(policies|namedLocations|templates|authenticationStrength/policies"
     r"|authenticationContextClassReferences|evaluate)(/.*)?", ["entra", "graph"]),
    (r"/deviceManagement/managedDevices(/\{[^/]+\}(/deviceCompliancePolicyStates)?)?", ["intune", "graph"]),
    (r"/deviceManagement/deviceCompliancePolicies(/.*)?", ["intune", "graph"]),
    (r"/devices(/\{[^/]+\})?", ["entra", "graph"]),
    (r"/deviceManagement/deviceCompliancePolicyDeviceStateSummary", ["intune", "graph"]),
    (r"/deviceManagement/deviceCompliancePolicySettingStateSummaries(/.*)?", ["intune", "graph"]),
)
ENUMS = (
    # (schema name, property it describes, services)
    ("conditionalAccessGrantControl", "conditionalAccessGrantControls.builtInControls", ["entra", "graph"]),
    ("conditionalAccessPolicyState", "conditionalAccessPolicy.state", ["entra", "graph"]),
    ("conditionalAccessDevicePlatform", "conditionalAccessPlatforms.includePlatforms", ["entra", "graph"]),
    ("conditionalAccessClientApp", "conditionalAccessConditionSet.clientAppTypes", ["entra", "graph"]),
    ("complianceState", "managedDevice.complianceState", ["intune", "graph"]),
    ("complianceStatus", "deviceComplianceDeviceStatus.status", ["intune", "graph"]),
    ("deviceComplianceActionType", "deviceComplianceActionItem.actionType", ["intune", "graph"]),
)

PIN_OPENAPI = "msgraph-metadata-060cc9c1"
PIN_PERMISSIONS = "graph-devx-content-787294"
OPENAPI_REPO_PATH = "openapi/v1.0/openapi.yaml"
PERMISSIONS_REPO_PATH = "permissions/new/permissions.json"


def scan_operations(lines, scopes):
    """Return a list of dicts: path, method, operationId, docUrl, line, services.

    scopes is a list of (regular expression, services). A path is wanted when it
    matches one expression completely and does not contain $count.
    """
    compiled = [(re.compile(expression), services) for expression, services in scopes]
    ops = []
    in_paths = False
    path = None
    method = None
    in_external = False
    current = None
    for number, raw in enumerate(lines, 1):
        line = raw.rstrip("\n")
        if line.startswith("paths:"):
            in_paths = True
            continue
        if in_paths and line and not line.startswith(" "):
            break  # next top level key, paths section is over
        if not in_paths:
            continue
        # Paths with {parameters} are quoted in the file, so accept 'path' and "path" too.
        m = re.match(r"^  ['\"]?(/[^'\"\s]*)['\"]?:\s*$", line)
        if m:
            path = m.group(1)
            method = None
            current = None
            continue
        if re.match(r"^  \S", line):
            # Any other key at path level: do not let methods attach to the previous path.
            path = None
            method = None
            current = None
            continue
        m = re.match(r"^    (get|post|patch|put|delete):\s*$", line)
        if m and path is not None:
            method = m.group(1)
            in_external = False
            services = None
            if "$count" not in path:
                for expression, scope_services in compiled:
                    if expression.fullmatch(path):
                        services = scope_services
                        break
            current = None
            if services:
                current = {"path": path, "method": method.upper(), "operationId": None, "docUrl": None,
                           "line": number, "services": services}
                ops.append(current)
            continue
        if current is None:
            continue
        m = re.match(r"^      operationId:\s*(\S+)\s*$", line)
        if m:
            current["operationId"] = m.group(1)
            continue
        if re.match(r"^      externalDocs:\s*$", line):
            in_external = True
            continue
        if in_external:
            m = re.match(r"^        url:\s*(\S+)\s*$", line)
            if m:
                current["docUrl"] = m.group(1)
                in_external = False
    return ops


def scan_enum(lines, schema_name):
    """Return (values, first_line, last_line) for components.schemas.microsoft.graph.<name>, or None."""
    key = "    microsoft.graph.%s:" % schema_name
    for index, raw in enumerate(lines):
        if raw.rstrip("\n") != key:
            continue
        values = []
        in_enum = False
        for offset, raw2 in enumerate(lines[index + 1:], 1):
            line = raw2.rstrip("\n")
            if re.match(r"^    \S", line):
                break  # next schema
            if re.match(r"^      enum:\s*$", line):
                in_enum = True
                continue
            if in_enum:
                m = re.match(r"^        - (\S+)\s*$", line)
                if m:
                    values.append(m.group(1))
                    continue
                in_enum = False
        if not values:
            return None
        return values, index + 1, index + 1 + offset - 1
    return None


def normalise(path):
    """Lower case and replace every {parameter} with {} so two files can be compared."""
    return re.sub(r"\{[^}]*\}", "{}", path.lower())


def index_permissions(permissions):
    """Map (normalised path, METHOD) to a list of grants.

    A grant is (permission name, scheme key, is least privileged for that scheme).
    Path keys with a query part are skipped on purpose, they describe a narrower case.
    """
    index = {}
    for name, body in permissions.items():
        for path_set in body.get("pathSets", []):
            for path, rule in path_set.get("paths", {}).items():
                if "?" in path:
                    continue
                least = set()
                match = re.search(r"least=([A-Za-z,]+)", rule or "")
                if match:
                    least = set(match.group(1).split(","))
                for method in path_set.get("methods", []):
                    for scheme in path_set.get("schemeKeys", []):
                        index.setdefault((normalise(path), method.upper()), []).append((name, scheme, scheme in least))
    return index


def grants_for(index, path, method):
    """Return the permission list in the shape the fact schema wants, sorted."""
    found = {}
    for name, scheme, is_least in index.get((normalise(path), method), []):
        if scheme == "DelegatedWork":
            kind = "delegated"
        elif scheme == "Application":
            kind = "application"
        else:
            continue  # personal accounts and other schemes are out of scope
        found[(kind, name)] = is_least
    return [
        {"kind": kind, "name": name, "leastPrivileged": found[(kind, name)]}
        for kind, name in sorted(found)
    ]


READ_ON_WRITE_NOTE = (
    "The source lists a read only permission for a method that changes data. This may be correct, because a write "
    "can need read access to objects it refers to, but it may also be a mistake in the source. Check the cited "
    "source page before relying on it. The grant is kept as extracted."
)


def flags_for(method, grants):
    """Plausibility flags for an operation. Flags never drop or change a grant.

    read-permission-on-write-method: a permission whose name has a segment exactly "Read" (Policy.Read.All) is
    listed for POST, PATCH, PUT or DELETE. ReadWrite names are not read only and are not flagged.
    """
    if method not in ("POST", "PATCH", "PUT", "DELETE"):
        return []
    names = sorted({g["name"] for g in grants if "Read" in g["name"].split(".")})
    if not names:
        return []
    return [{"code": "read-permission-on-write-method", "permissions": names, "note": READ_ON_WRITE_NOTE}]


def slug_for(method, path):
    words = path.lower().replace("/identity/conditionalaccess", "/ca", 1).replace("/devicemanagement", "/dm", 1)
    words = re.sub(r"\{[^}]*\}", "by-id", words)
    words = re.sub(r"[^a-z0-9]+", "-", words).strip("-")
    slug = "graph-%s-%s" % (method.lower(), words)
    if len(slug) > 80:
        digest = hashlib.sha256(slug.encode()).hexdigest()[:8]
        slug = slug[:70].rstrip("-") + "-" + digest
    return slug


def sha256_json(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def operation_record(op, grants, today):
    permission_count = len(grants)
    least = [g["name"] for g in grants if g["leastPrivileged"]]
    statement = (
        "Microsoft Graph v1.0 describes %s %s (operation id %s). "
        "The permissions data lists %d delegated or application permissions for it, %d marked least privileged."
        % (op["method"], op["path"], op["operationId"], permission_count, len(least))
    )
    flags = flags_for(op["method"], grants)
    record = {
        "schema": "fact/1",
        "type": "fact",
        "id": slug_for(op["method"], op["path"]),
        "entity": "graph-operation",
        "subject": "%s %s" % (op["method"], op["path"]),
        "services": op["services"],
        "statement": statement,
        "data": {
            "method": op["method"],
            "path": op["path"],
            "operationId": op["operationId"],
            "permissions": grants,
        },
        "source": {
            "pin": PIN_PERMISSIONS,
            "path": PERMISSIONS_REPO_PATH,
            "url": op["docUrl"] or "https://learn.microsoft.com/graph/api/overview",
            "changes": "restructured",
        },
        "sourceHash": sha256_json(grants),
        "extracted": {"method": "script", "by": VERSION, "on": today},
        "status": "extracted",
        "created": today,
        "updated": today,
    }
    if flags:
        record["flags"] = flags
    return record


def enum_record(schema_name, described, services, values, first, last, openapi_commit, today):
    return {
        "schema": "fact/1",
        "type": "fact",
        "id": "graph-enum-" + re.sub(r"[^a-z0-9]+", "-", schema_name.lower()).strip("-"),
        "entity": "enum",
        "subject": "microsoft.graph.%s" % schema_name,
        "services": services,
        "statement": "In the Microsoft Graph v1.0 description the type %s has these values: %s." % (schema_name, ", ".join(values)),
        "data": {"of": described, "values": values},
        "source": {
            "pin": PIN_OPENAPI,
            "path": OPENAPI_REPO_PATH,
            "lines": "%d-%d" % (first, last),
            "url": "https://github.com/microsoftgraph/msgraph-metadata/blob/%s/%s#L%d-L%d" % (openapi_commit, OPENAPI_REPO_PATH, first, last),
            "changes": "as-is",
        },
        "extracted": {"method": "script", "by": VERSION, "on": today},
        "status": "extracted",
        "created": today,
        "updated": today,
    }


def write_record(out_dir, record):
    path = os.path.join(out_dir, record["id"] + ".json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(record, handle, indent=2, ensure_ascii=False)
        handle.write("\n")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--openapi", required=True)
    parser.add_argument("--permissions", required=True)
    parser.add_argument("--openapi-commit", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--today", required=True, help="date written into the records, YYYY-MM-DD")
    args = parser.parse_args(argv)

    with open(args.openapi, encoding="utf-8") as handle:
        lines = handle.readlines()
    with open(args.permissions, encoding="utf-8") as handle:
        permissions = json.load(handle)["permissions"]

    index = index_permissions(permissions)
    written, skipped = [], []
    for op in scan_operations(lines, OPERATION_SCOPES):
        grants = grants_for(index, op["path"], op["method"])
        if not grants:
            skipped.append("%s %s: no permission entry in permissions.json" % (op["method"], op["path"]))
            continue
        if not op["operationId"]:
            skipped.append("%s %s: no operation id found" % (op["method"], op["path"]))
            continue
        record = operation_record(op, grants, args.today)
        if record["id"] in written:
            raise SystemExit("two operations produce the id %s, fix slug_for" % record["id"])
        write_record(args.out, record)
        written.append(record["id"])
    for schema_name, described, services in ENUMS:
        found = scan_enum(lines, schema_name)
        if not found:
            skipped.append("enum %s: not found" % schema_name)
            continue
        values, first, last = found
        record = enum_record(schema_name, described, services, values, first, last, args.openapi_commit, args.today)
        write_record(args.out, record)
        written.append(record["id"])
    print("wrote %d records" % len(written))
    for entry in skipped:
        print("SKIPPED " + entry)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
