"""Tests for content/validate_kb.py: the samples pass, and each rule catches what it should.
Run: python3 -m unittest discover -s content/tests
"""
import copy
import json
import os
import shutil
import sys
import tempfile
import unittest

CONTENT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, CONTENT)
import validate_kb  # noqa: E402


class Tree:
    """A throwaway copy of content/ that a test can change."""

    def __init__(self):
        self.dir = tempfile.mkdtemp()
        shutil.copytree(os.path.join(CONTENT, "schema"), os.path.join(self.dir, "schema"))
        shutil.copytree(os.path.join(CONTENT, "kb"), os.path.join(self.dir, "kb"))
        shutil.copytree(os.path.join(CONTENT, "registry"), os.path.join(self.dir, "registry"))
        shutil.copytree(os.path.join(CONTENT, "vocab"), os.path.join(self.dir, "vocab"))
        shutil.copytree(os.path.join(CONTENT, "audits"), os.path.join(self.dir, "audits"))
        # Pin scope fragments are part of the pin scope, so a copy of the real tree must carry them too.
        if os.path.isdir(os.path.join(CONTENT, "kb-pin-scope")):
            shutil.copytree(os.path.join(CONTENT, "kb-pin-scope"), os.path.join(self.dir, "kb-pin-scope"))

    def path(self, folder, name, sample=True):
        base = os.path.join(self.dir, "kb", "samples" if sample else "")
        return os.path.join(base, folder, name + ".json")

    def read(self, folder, name, sample=True):
        with open(self.path(folder, name, sample), encoding="utf-8") as f:
            return json.load(f)

    def write(self, folder, name, rec, sample=True):
        os.makedirs(os.path.dirname(self.path(folder, name, sample)), exist_ok=True)
        with open(self.path(folder, name, sample), "w", encoding="utf-8") as f:
            json.dump(rec, f, indent=2)

    def errors(self):
        return validate_kb.validate_tree(self.dir)[1]

    def close(self):
        shutil.rmtree(self.dir)


class KbTests(unittest.TestCase):
    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def assert_error(self, text):
        errs = self.t.errors()
        self.assertTrue(any(text in e for e in errs), f"expected an error containing {text!r}, got {errs}")

    def test_samples_pass_and_cover_every_type(self):
        count, errs = validate_kb.validate_tree(CONTENT)
        self.assertEqual(errs, [])
        for folder in validate_kb.KINDS:
            n = len([f for f in os.listdir(os.path.join(CONTENT, "kb", "samples", folder)) if f.endswith(".json")])
            self.assertGreaterEqual(n, 2, f"need two samples of {folder}")

    def test_pin_needs_a_full_commit(self):
        rec = self.t.read("pins", "memdocs-sample")
        rec["commit"] = "abc123"
        self.t.write("pins", "memdocs-sample", rec)
        self.assert_error("commit")

    def test_pin_needs_attribution(self):
        rec = self.t.read("pins", "memdocs-sample")
        del rec["attribution"]["changeNotice"]
        self.t.write("pins", "memdocs-sample", rec)
        self.assert_error("missing changeNotice")

    def test_pin_without_status_fields_is_rejected(self):
        good = self.t.read("pins", "memdocs-sample")
        for field in ("status", "lastSeenLive"):
            rec = dict(good)
            del rec[field]
            self.t.write("pins", "memdocs-sample", rec)
            self.assert_error(field)

    def test_pin_status_must_be_a_known_value(self):
        rec = self.t.read("pins", "memdocs-sample")
        rec["status"] = "archived"
        self.t.write("pins", "memdocs-sample", rec)
        self.assert_error("status")

    def test_pin_last_seen_live_cannot_precede_retrieved(self):
        rec = self.t.read("pins", "memdocs-sample")
        rec["lastSeenLive"] = "2026-01-01"
        self.t.write("pins", "memdocs-sample", rec)
        self.assert_error("lastSeenLive is before retrieved")

    def test_real_pin_cannot_use_placeholder_commit(self):
        rec = self.t.read("pins", "memdocs-sample")
        del rec["sample"]
        rec["id"] = "memdocs-real"
        self.t.write("pins", "memdocs-real", rec, sample=False)
        self.assert_error("real commit id")

    def test_sample_flag_required_under_samples(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        del rec["sample"]
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("sample")

    def test_fact_needs_the_keys_for_its_entity(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        del rec["data"]["permissions"]
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("missing permissions")

    def test_fact_source_needs_a_link_and_a_change_note(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        del rec["source"]["url"]
        del rec["source"]["changes"]
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("missing url")
        self.assert_error("missing changes")

    def test_fact_pin_must_exist(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["source"]["pin"] = "no-such-pin"
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("does not exist")

    def test_fact_path_must_be_inside_pin_scope(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["source"]["path"] = "somewhere/else.md"
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("outside the pin's pathScope")

    def test_source_quote_is_optional_and_capped_at_300_characters(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["source"]["quote"] = "A short exact sentence from the pinned file."
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assertEqual(self.t.errors(), [])
        rec["source"]["quote"] = "x" * 301
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assertTrue(self.t.errors(), "a quote over 300 characters must be rejected")
        rec["source"]["quote"] = ""
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assertTrue(self.t.errors(), "an empty quote must be rejected")

    def test_fact_cannot_use_external_source(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["source"] = {
            "url": "https://example.com/post", "changes": "pointer-only",
            "external": {"title": "A post", "publisher": "blog", "retrieved": "2026-12-03"},
        }
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("pinned repo file")

    def test_reviewed_fact_needs_reviewer(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["status"] = "reviewed"
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("missing reviewedBy")

    def test_knowledge_needs_a_caveat(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        del rec["caveat"]
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("missing caveat")

    def test_unverified_cannot_be_published(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        rec["status"] = "published"
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("trust.label")

    def test_checked_label_needs_its_evidence(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        rec["trust"] = {"label": "checked-against-docs"}
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("missing checkedOn")
        self.assert_error("missing nextReview")

    def test_tested_label_needs_a_passing_test(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        rec["trust"] = {
            "label": "tested-in-tenant", "checkedOn": "2026-12-03", "method": "followed the steps",
            "checkedBy": {"kind": "human", "ref": "sample"}, "nextReview": "2027-03-03",
            "tenantRef": "demo-tenant-1", "uiNote": "portal as of 2026-12-03",
        }
        rec["status"] = "published"
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("at least one test with result pass")
        rec["tests"] = [{"date": "2026-12-03", "tenantRef": "demo-tenant-1", "result": "pass", "note": "worked"}]
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        # The only thing left is the audit ledger entry, which the verified rule tests in test_verified_rule.py.
        self.assertEqual([e for e in self.t.errors() if "audit ledger" not in e], [])

    def test_external_source_only_for_unverified_or_community(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        rec["sources"] = [{
            "url": "https://example.com/post", "changes": "pointer-only",
            "external": {"title": "A post", "publisher": "blog", "retrieved": "2026-12-03"},
        }]
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assertEqual(self.t.errors(), [])
        rec["trust"] = {
            "label": "checked-against-docs", "checkedOn": "2026-12-03", "method": "read the page",
            "checkedBy": {"kind": "agent", "ref": "sample"}, "nextReview": "2027-03-03",
        }
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("external source")

    def test_source_cannot_be_both_pin_and_external(self):
        rec = self.t.read("knowledge", "compliance-policy-portal-location")
        rec["sources"][0]["external"] = {"title": "A post", "publisher": "blog", "retrieved": "2026-12-03"}
        self.t.write("knowledge", "compliance-policy-portal-location", rec)
        self.assert_error("exactly one")

    def test_basedon_must_resolve(self):
        rec = self.t.read("knowledge", "compliance-default-for-unassigned-devices")
        rec["basedOn"] = ["fact/not-a-fact"]
        self.t.write("knowledge", "compliance-default-for-unassigned-devices", rec)
        self.assert_error("does not exist")

    def test_real_record_cannot_use_a_sample(self):
        rec = copy.deepcopy(self.t.read("knowledge", "compliance-default-for-unassigned-devices"))
        del rec["sample"]
        rec["id"] = "real-record"
        self.t.write("knowledge", "real-record", rec, sample=False)
        self.assert_error("may not use samples")

    def test_event_confirmed_needs_confirmation_source(self):
        rec = self.t.read("events", "sample-defender-retirement-notice")
        rec["status"] = "confirmed"
        self.t.write("events", "sample-defender-retirement-notice", rec)
        self.assert_error("missing confirmedBy")

    def test_event_confirmed_needs_confirmed_on_date(self):
        rec = self.t.read("events", "sample-defender-retirement-notice")
        rec["status"] = "confirmed"
        self.t.write("events", "sample-defender-retirement-notice", rec)
        self.assert_error("missing confirmedOn")

    def test_event_confirmation_must_be_official(self):
        rec = self.t.read("events", "sample-defender-retirement-notice")
        rec["status"] = "confirmed"
        rec["confirmedOn"] = "2026-12-03"
        rec["confirmedBy"] = {
            "url": "https://example.com/post", "changes": "pointer-only",
            "external": {"title": "A post", "publisher": "reddit", "retrieved": "2026-12-03"},
        }
        self.t.write("events", "sample-defender-retirement-notice", rec)
        self.assert_error("official Microsoft docs source")

    def test_event_needs_attribution_and_valid_kind(self):
        rec = self.t.read("events", "sample-defender-retirement-notice")
        del rec["attribution"]
        rec["kind"] = "banana"
        self.t.write("events", "sample-defender-retirement-notice", rec)
        self.assert_error("missing attribution")
        self.assert_error("not one of")

    def test_id_must_match_file_name(self):
        rec = self.t.read("events", "sample-defender-retirement-notice")
        rec["id"] = "something-else"
        self.t.write("events", "sample-defender-retirement-notice", rec)
        self.assert_error("id must equal the file name")

    def test_dashes_are_rejected(self):
        path = self.t.path("events", "sample-defender-retirement-notice")
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        with open(path, "w", encoding="utf-8") as f:
            f.write(raw.replace("Invented example.", "Invented " + chr(0x2014) + " example."))
        self.assert_error("em or en dash")

    def test_records_in_the_wrong_place_are_not_silently_skipped(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        for rel in [
            os.path.join("facts", "intune", "nested.json"),        # nested folder
            os.path.join("fact", "misspelt.json"),                 # misspelt folder
            os.path.join("facts", "upper.JSON"),                   # wrong extension case
            os.path.join("facts", "no-extension"),                 # no extension
            os.path.join("samples", "facts", "intune", "n.json"),  # nested under samples
            "stray.json",                                          # directly under kb
            os.path.join("samples", "stray.json"),
        ]:
            path = os.path.join(self.t.dir, "kb", rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(rec, f)
            errs = self.t.errors()
            self.assertTrue(any(rel in e and "not where a record may live" in e for e in errs), f"{rel}: {errs}")
            os.remove(path)
        self.assertEqual(self.t.errors(), [])

    def test_dotdot_in_a_path_is_rejected(self):
        for bad in ["intune/../secrets.md", "../intune/x.md", "/intune/x.md", "intune//x.md", "intune/./x.md", "intune\\x.md"]:
            rec = self.t.read("facts", "managed-device-compliance-state-values")
            rec["source"]["pin"] = "memdocs-sample"
            rec["source"]["path"] = bad
            self.t.write("facts", "managed-device-compliance-state-values", rec)
            self.assert_error("plain relative path")

    def test_dotdot_in_pin_scope_is_rejected(self):
        rec = self.t.read("pins", "memdocs-sample")
        rec["pathScope"] = ["intune/.."]
        self.t.write("pins", "memdocs-sample", rec)
        self.assert_error("pathScope entry")

    def test_dotdot_in_event_pin_path_is_rejected(self):
        rec = self.t.read("events", "sample-intune-whats-new-entry")
        rec["pin"]["path"] = "intune/../x.md"
        self.t.write("events", "sample-intune-whats-new-entry", rec)
        self.assert_error("plain relative path")

    def test_wrong_field_types_report_errors_instead_of_crashing(self):
        cases = [
            ("facts", "graph-list-managed-devices", lambda r: r.update(source="not an object")),
            ("facts", "graph-list-managed-devices", lambda r: r["source"].update(pin=["a"])),
            ("facts", "graph-list-managed-devices", lambda r: r.update(id=["x"])),
            ("facts", "graph-list-managed-devices", lambda r: r.update(type=5)),
            ("facts", "graph-list-managed-devices", lambda r: r.update(data="text")),
            ("knowledge", "compliance-policy-portal-location", lambda r: r.update(sources="oops")),
            ("knowledge", "compliance-policy-portal-location", lambda r: r.update(basedOn="fact/x")),
            ("knowledge", "compliance-policy-portal-location", lambda r: r.update(trust="unverified")),
            ("events", "sample-defender-retirement-notice", lambda r: r.update(affects={"a": 1})),
            ("events", "sample-defender-retirement-notice", lambda r: r.update(tier="1")),
            ("pins", "memdocs-sample", lambda r: r.update(pathScope="intune")),
            ("pins", "memdocs-sample", lambda r: r.update(attribution=[])),
        ]
        for folder, name, change in cases:
            tree = Tree()
            try:
                rec = tree.read(folder, name)
                change(rec)
                tree.write(folder, name, rec)
                errs = tree.errors()  # must not raise
                self.assertTrue(errs, f"{folder}/{name} with a wrong type should be reported")
            finally:
                tree.close()

    def test_non_object_and_broken_json_are_reported(self):
        with open(self.t.path("facts", "list-record"), "w", encoding="utf-8") as f:
            f.write("[1, 2]")
        with open(self.t.path("facts", "broken"), "w", encoding="utf-8") as f:
            f.write("{not json")
        errs = self.t.errors()
        self.assertTrue(any("must be a JSON object" in e for e in errs), errs)
        self.assertTrue(any("cannot read" in e for e in errs), errs)

    def test_unknown_field_is_rejected(self):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["extra"] = 1
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("unknown field extra")

    def _registry(self, change):
        path = os.path.join(self.t.dir, "registry", "sources.json")
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        change(data)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def test_registry_samples_validate(self):
        with open(os.path.join(CONTENT, "registry", "sources.json"), encoding="utf-8") as f:
            self.assertGreaterEqual(len(json.load(f)["sources"]), 2)
        self.assertEqual(self.t.errors(), [])

    def test_registry_missing_normal_gap_fails(self):
        self._registry(lambda d: d["sources"][0].pop("normalGapDays"))
        self.assert_error("normalGapDays")

    def test_registry_missing_terms_note_fails(self):
        self._registry(lambda d: d["sources"][0].pop("termsNote"))
        self.assert_error("termsNote")

    def test_registry_empty_terms_note_fails(self):
        self._registry(lambda d: d["sources"][0].update(termsNote=""))
        self.assert_error("termsNote")

    def test_registry_duplicate_id_fails(self):
        self._registry(lambda d: d["sources"][1].update(id=d["sources"][0]["id"]))
        self.assert_error("used twice")

    def test_registry_alarm_gap_must_exceed_normal_gap(self):
        self._registry(lambda d: d["sources"][0].update(alarmGapDays=d["sources"][0]["normalGapDays"]))
        self.assert_error("alarmGapDays must be larger")

    def test_registry_bad_lane_and_tier_fail(self):
        self._registry(lambda d: d["sources"][0].update(lane="fast", tier=4))
        errs = self.t.errors()
        self.assertTrue(any("lane" in e for e in errs) and any("tier" in e for e in errs), errs)

    def test_registry_unknown_field_fails(self):
        self._registry(lambda d: d["sources"][0].update(extra=1))
        self.assert_error("unknown field extra")

    def _supersede(self, name, by):
        rec = self.t.read("facts", name)
        rec["status"] = "superseded"
        rec["supersededBy"] = f"fact/{by}"
        self.t.write("facts", name, rec)

    def test_supersededby_cycle_fails(self):
        a, b = "graph-list-managed-devices", "managed-device-compliance-state-values"
        self._supersede(a, b)
        self._supersede(b, a)
        self.assert_error("reference cycle")

    def test_supersededby_self_loop_fails(self):
        a = "graph-list-managed-devices"
        self._supersede(a, a)
        self.assert_error("reference cycle")

    def test_supersededby_chain_without_loop_passes(self):
        self._supersede("graph-list-managed-devices", "managed-device-compliance-state-values")
        self.assertEqual(self.t.errors(), [])

    def test_dangling_affects_fails(self):
        rec = self.t.read("events", "sample-intune-whats-new-entry")
        rec["affects"] = ["fact/not-a-fact"]
        self.t.write("events", "sample-intune-whats-new-entry", rec)
        self.assert_error("affects points at fact/not-a-fact, which does not exist")

    def test_dangling_related_fails(self):
        rec = self.t.read("knowledge", "compliance-default-for-unassigned-devices")
        rec["related"] = ["knowledge/not-a-record"]
        self.t.write("knowledge", "compliance-default-for-unassigned-devices", rec)
        self.assert_error("related points at knowledge/not-a-record, which does not exist")

    def vocab(self):
        path = os.path.join(self.t.dir, "vocab", "services.json")
        with open(path, encoding="utf-8") as f:
            return path, json.load(f)

    def write_vocab(self, path, data):
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def test_service_vocab_has_at_least_60_services(self):
        ids, errs = validate_kb.validate_services_vocab(CONTENT)
        self.assertEqual(errs, [])
        self.assertGreaterEqual(len(ids), 60)

    def test_every_schema_service_is_in_the_vocab(self):
        with open(os.path.join(CONTENT, "schema", "common.schema.json"), encoding="utf-8") as f:
            enum = json.load(f)["$defs"]["services"]["items"]["enum"]
        ids, _ = validate_kb.validate_services_vocab(CONTENT)
        self.assertEqual(sorted(set(enum) - ids), [])

    def test_service_not_in_vocab_fails(self):
        path, data = self.vocab()
        data["services"] = [s for s in data["services"] if s["id"] != "teams"]
        self.write_vocab(path, data)
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["services"] = ["teams"]
        self.t.write("facts", "graph-list-managed-devices", rec)
        self.assert_error("service 'teams' is not in content/vocab/services.json")

    def test_vocab_parent_must_exist(self):
        path, data = self.vocab()
        data["services"][1]["parent"] = "no-such-service"
        self.write_vocab(path, data)
        self.assert_error("parent 'no-such-service'")

    def test_vocab_ids_are_unique(self):
        path, data = self.vocab()
        data["services"].append(dict(data["services"][0]))
        self.write_vocab(path, data)
        self.assert_error("id is used twice")

    def test_vocab_status_and_source_are_checked(self):
        path, data = self.vocab()
        data["services"][0]["status"] = "maybe"
        data["services"][1]["firstSource"] = "http://example.invalid/"
        self.write_vocab(path, data)
        self.assert_error("status must be one of")
        self.assert_error("firstSource must be an https address")

    def test_missing_vocab_file_is_an_error(self):
        os.remove(os.path.join(self.t.dir, "vocab", "services.json"))
        self.assert_error("vocab/services.json: cannot read")

    def test_orphan_facts_are_counted_not_errors(self):
        notes = []
        count, errs = validate_kb.validate_tree(self.t.dir, notes)
        self.assertEqual(errs, [])
        self.assertTrue(any(n.startswith("orphan facts") for n in notes), notes)

    def test_fact_that_knowledge_builds_on_is_not_an_orphan(self):
        def rec(kind, ident, **more):
            return {"ok": True, "sample": False, "rec": {"type": kind, "id": ident, **more}}

        facts = [rec("fact", "a"), rec("fact", "b")]
        self.assertEqual(validate_kb.orphan_facts(facts), ["a", "b"])
        built_on = facts + [rec("knowledge", "k", basedOn=["fact/a"])]
        self.assertEqual(validate_kb.orphan_facts(built_on), ["b"])
        cited = built_on + [rec("change-event", "e", affects=["fact/b"])]
        self.assertEqual(validate_kb.orphan_facts(cited), [])

    def test_every_record_schema_carries_an_integer_version(self):
        # The version lives in the `schema` field, as <type>/<integer starting at 1> (decision 0005, versioning).
        schema_dir = os.path.join(CONTENT, "schema")
        checked = 0
        for name in sorted(os.listdir(schema_dir)):
            if name == "common.schema.json":
                continue
            with open(os.path.join(schema_dir, name), encoding="utf-8") as f:
                spec = json.load(f)
            self.assertIn("schema", spec["required"], name)
            const = spec["properties"]["schema"]["const"]
            # The source registry file has a version but no `type` field, so it only needs the number.
            kind = spec["properties"].get("type", {}).get("const", "[a-z-]+")
            self.assertRegex(const, rf"^{kind}/[1-9][0-9]*$", name)
            checked += 1
        self.assertGreaterEqual(checked, 5)

    def test_record_without_schema_version_fails(self):
        rec = self.t.read("knowledge", "compliance-default-for-unassigned-devices")
        del rec["schema"]
        self.t.write("knowledge", "compliance-default-for-unassigned-devices", rec)
        self.assert_error("schema")

    def test_record_with_unknown_or_bad_schema_version_fails(self):
        for bad in ("knowledge/2", "knowledge/0", "knowledge/one", "knowledge"):
            rec = self.t.read("knowledge", "compliance-default-for-unassigned-devices")
            rec["schema"] = bad
            self.t.write("knowledge", "compliance-default-for-unassigned-devices", rec)
            self.assert_error("$.schema")

    def test_every_real_and_sample_record_has_its_version(self):
        for dirpath, _, names in os.walk(os.path.join(CONTENT, "kb")):
            for name in names:
                if not name.endswith(".json"):
                    continue
                with open(os.path.join(dirpath, name), encoding="utf-8") as f:
                    rec = json.load(f)
                self.assertRegex(rec.get("schema", ""), rf"^{rec['type']}/[1-9][0-9]*$", os.path.join(dirpath, name))

class ScopeFragmentTests(unittest.TestCase):
    """Path scope fragments: content/kb-pin-scope/<pin id>/<name>.txt widen a pin without editing its file."""

    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def assert_error(self, text):
        errs = self.t.errors()
        self.assertTrue(any(text in e for e in errs), f"expected an error containing {text!r}, got {errs}")

    def fragment(self, pin, name, text):
        d = os.path.join(self.t.dir, "kb-pin-scope", pin)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, name), "w", encoding="utf-8") as f:
            f.write(text)

    def cite(self, path):
        rec = self.t.read("facts", "graph-list-managed-devices")
        rec["source"]["path"] = path
        self.t.write("facts", "graph-list-managed-devices", rec)

    def test_fragment_widens_the_scope(self):
        self.cite("somewhere/else.md")
        self.assert_error("outside the pin's pathScope")
        self.fragment("graph-docs-sample", "pr-one.txt", "# why\nsomewhere\n")
        self.assertEqual(self.t.errors(), [])

    def test_two_fragments_add_up(self):
        self.fragment("graph-docs-sample", "pr-one.txt", "one\n")
        self.fragment("graph-docs-sample", "pr-two.txt", "two\n")
        self.cite("two/x.md")
        self.assertEqual(self.t.errors(), [])
        self.cite("one/x.md")
        self.assertEqual(self.t.errors(), [])

    def test_fragment_for_unknown_pin_is_an_error(self):
        self.fragment("no-such-pin", "pr-one.txt", "a/b\n")
        self.assert_error("no source pin with this id")

    def test_fragment_path_must_be_plain(self):
        self.fragment("graph-docs-sample", "pr-one.txt", "../up\n")
        self.assert_error("plain relative path")

    def test_empty_fragment_and_odd_name_are_errors(self):
        self.fragment("graph-docs-sample", "pr-one.txt", "# nothing\n")
        self.fragment("graph-docs-sample", "notes.md", "a\n")
        self.assert_error("holds no paths")
        self.assert_error("plain names ending in .txt")


if __name__ == "__main__":
    unittest.main()
