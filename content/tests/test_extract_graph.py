"""Tests for scripts/kb/extract_graph.py, using tiny fixtures, not the 45 MB file."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "kb"))
import extract_graph as eg  # noqa: E402

OPENAPI = """openapi: 3.0.4
paths:
  /identity/conditionalAccess/policies:
    description: x
    get:
      summary: List
      externalDocs:
        description: Find more info here
        url: https://learn.microsoft.com/graph/api/list
      operationId: identity.conditionalAccess.ListPolicies
    post:
      operationId: identity.conditionalAccess.CreatePolicies
  /identity/conditionalAccess/policies/$count:
    get:
      operationId: counts
  '/identity/conditionalAccess/policies/{conditionalAccessPolicy-id}':
    patch:
      operationId: identity.conditionalAccess.UpdatePolicies
  /other/thing:
    get:
      operationId: other
components:
  schemas:
    microsoft.graph.aaa:
      enum:
        - one
        - two
      type: string
    microsoft.graph.complianceState:
      title: complianceState
      enum:
        - unknown
        - compliant
      type: string
    microsoft.graph.zzz:
      type: string
"""

PERMISSIONS = {
    "Policy.Read.All": {"pathSets": [{
        "schemeKeys": ["DelegatedWork", "Application", "DelegatedPersonal"],
        "methods": ["GET", "PATCH"],
        "paths": {
            "/identity/conditionalaccess/policies": "least=DelegatedWork",
            "/identity/conditionalaccess/policies/{id}": "",
            "/identity/conditionalaccess/policies?$filter=x": "least=Application",
        },
    }]},
    "Policy.ReadWrite.ConditionalAccess": {"pathSets": [{
        "schemeKeys": ["DelegatedWork"],
        "methods": ["PATCH"],
        "paths": {"/identity/conditionalaccess/policies/{id}": "least=DelegatedWork"},
    }]},
}


SCOPES = [(r"/identity/conditionalAccess/policies(/.*)?", ["entra", "graph"])]


class ScannerTests(unittest.TestCase):
    def setUp(self):
        self.lines = OPENAPI.splitlines(keepends=True)

    def test_scope_is_a_full_match_not_a_prefix(self):
        ops = eg.scan_operations(self.lines, [(r"/identity/conditionalAccess/pol", ["graph"])])
        self.assertEqual(ops, [])

    def test_finds_operations_and_skips_count_and_other_paths(self):
        ops = eg.scan_operations(self.lines, SCOPES)
        found = [(o["method"], o["path"]) for o in ops]
        self.assertEqual(found, [
            ("GET", "/identity/conditionalAccess/policies"),
            ("POST", "/identity/conditionalAccess/policies"),
            ("PATCH", "/identity/conditionalAccess/policies/{conditionalAccessPolicy-id}"),
        ])

    def test_quoted_path_does_not_attach_to_previous_path(self):
        ops = eg.scan_operations(self.lines, SCOPES)
        patch = [o for o in ops if o["method"] == "PATCH"][0]
        self.assertEqual(patch["operationId"], "identity.conditionalAccess.UpdatePolicies")

    def test_reads_doc_url_and_operation_id(self):
        ops = eg.scan_operations(self.lines, SCOPES)
        self.assertEqual(ops[0]["docUrl"], "https://learn.microsoft.com/graph/api/list")
        self.assertEqual(ops[0]["operationId"], "identity.conditionalAccess.ListPolicies")
        self.assertIsNone(ops[1]["docUrl"])

    def test_enum_values_and_line_range(self):
        values, first, last = eg.scan_enum(self.lines, "complianceState")
        self.assertEqual(values, ["unknown", "compliant"])
        self.assertEqual(self.lines[first - 1].strip(), "microsoft.graph.complianceState:")
        self.assertEqual(self.lines[last - 1].strip(), "type: string")

    def test_enum_missing_returns_none(self):
        self.assertIsNone(eg.scan_enum(self.lines, "nope"))
        self.assertIsNone(eg.scan_enum(self.lines, "zzz"))


class PermissionTests(unittest.TestCase):
    def setUp(self):
        self.index = eg.index_permissions(PERMISSIONS)

    def test_template_names_are_matched_across_files(self):
        grants = eg.grants_for(self.index, "/identity/conditionalAccess/policies/{conditionalAccessPolicy-id}", "PATCH")
        self.assertEqual([(g["kind"], g["name"], g["leastPrivileged"]) for g in grants], [
            ("application", "Policy.Read.All", False),
            ("delegated", "Policy.Read.All", False),
            ("delegated", "Policy.ReadWrite.ConditionalAccess", True),
        ])

    def test_least_privileged_is_per_scheme(self):
        grants = eg.grants_for(self.index, "/identity/conditionalAccess/policies", "GET")
        self.assertEqual([(g["kind"], g["leastPrivileged"]) for g in grants], [
            ("application", False),
            ("delegated", True),
        ])

    def test_personal_scheme_and_query_paths_are_ignored(self):
        grants = eg.grants_for(self.index, "/identity/conditionalAccess/policies", "GET")
        self.assertEqual(len(grants), 2)

    def test_no_entry_gives_empty_list(self):
        self.assertEqual(eg.grants_for(self.index, "/identity/conditionalAccess/policies", "DELETE"), [])


def grant(kind, name):
    return {"kind": kind, "name": name, "leastPrivileged": False}


class FlagTests(unittest.TestCase):
    def test_read_permission_on_a_write_method_is_flagged(self):
        grants = [grant("application", "Policy.Read.ConditionalAccess"), grant("delegated", "Policy.Read.ConditionalAccess"),
                  grant("delegated", "AuthenticationContext.ReadWrite.All")]
        flags = eg.flags_for("DELETE", grants)
        self.assertEqual(len(flags), 1)
        self.assertEqual(flags[0]["code"], "read-permission-on-write-method")
        self.assertEqual(flags[0]["permissions"], ["Policy.Read.ConditionalAccess"])

    def test_all_write_methods_are_checked(self):
        for method in ("POST", "PATCH", "PUT", "DELETE"):
            self.assertEqual(len(eg.flags_for(method, [grant("delegated", "Policy.Read.All")])), 1, method)

    def test_get_and_readwrite_are_not_flagged(self):
        self.assertEqual(eg.flags_for("GET", [grant("delegated", "Policy.Read.All")]), [])
        self.assertEqual(eg.flags_for("PATCH", [grant("delegated", "Policy.ReadWrite.All")]), [])

    def test_record_keeps_the_grant_and_carries_the_flag(self):
        op = {"method": "DELETE", "path": "/x/{id}", "operationId": "x.Delete", "services": ["graph"], "docUrl": None}
        grants = [grant("delegated", "Policy.Read.All")]
        record = eg.operation_record(op, grants, "2026-12-04")
        self.assertEqual(record["data"]["permissions"], grants)
        self.assertEqual(record["flags"][0]["permissions"], ["Policy.Read.All"])
        get = eg.operation_record(dict(op, method="GET"), grants, "2026-12-04")
        self.assertNotIn("flags", get)


class RecordTests(unittest.TestCase):
    def test_slugs_are_valid_unique_and_short(self):
        a = eg.slug_for("GET", "/identity/conditionalAccess/policies/{conditionalAccessPolicy-id}")
        self.assertEqual(a, "graph-get-ca-policies-by-id")
        long_path = "/identity/conditionalAccess/authenticationStrength/policies/{x}/combinationConfigurations/{y}"
        b = eg.slug_for("PATCH", long_path)
        c = eg.slug_for("PATCH", long_path + "/more")
        self.assertLessEqual(len(b), 80)
        self.assertNotEqual(b, c)

    def test_operation_record_shape(self):
        op = {"method": "GET", "path": "/p", "operationId": "o", "docUrl": None, "services": ["intune", "graph"]}
        grants = [{"kind": "delegated", "name": "A", "leastPrivileged": True}]
        record = eg.operation_record(op, grants, "2026-12-03")
        self.assertEqual(record["entity"], "graph-operation")
        self.assertEqual(record["services"], ["intune", "graph"])
        self.assertEqual(record["data"]["permissions"], grants)
        self.assertEqual(len(record["sourceHash"]), 64)
        self.assertNotIn(chr(0x2014), record["statement"])


if __name__ == "__main__":
    unittest.main()
