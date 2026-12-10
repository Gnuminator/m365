"""Tests for the verified rule in content/validate_kb.py (decision 0021, audit finding 6).
A record may carry checked-against-docs or tested-in-tenant only with an independent checker and a matching audit ledger entry.
Each test tries one way to get a label it should not have, and one control proves the good case passes.
Run: python3 -m unittest discover -s content/tests
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

CONTENT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, CONTENT)
import validate_kb  # noqa: E402

RECORD = "compliance-policy-portal-location"
CHECKER = {"kind": "agent", "ref": "independent checker session_01ABCDEFGHIJKLMNOP"}


class Tree:
    def __init__(self):
        self.dir = tempfile.mkdtemp()
        # The real audits come along, because the real records are labelled and must keep passing.
        for part in ("schema", "kb", "registry", "vocab", "audits"):
            shutil.copytree(os.path.join(CONTENT, part), os.path.join(self.dir, part))
        # Pin scope fragments are part of the pin scope, so a copy of the real tree must carry them too.
        if os.path.isdir(os.path.join(CONTENT, "kb-pin-scope")):
            shutil.copytree(os.path.join(CONTENT, "kb-pin-scope"), os.path.join(self.dir, "kb-pin-scope"))
        self.rec_path = os.path.join(self.dir, "kb", "samples", "knowledge", RECORD + ".json")
        with open(self.rec_path, encoding="utf-8") as f:
            self.rec = json.load(f)

    def set_record(self, label="checked-against-docs", checker=CHECKER, checked_on="2026-12-05", **extra):
        self.rec["trust"] = {
            "label": label, "checkedOn": checked_on, "checkedBy": checker, "method": "read the pinned page",
            "nextReview": "2027-03-01",
        }
        if label == "tested-in-tenant":
            self.rec["trust"].update(tenantRef="demo-tenant-1", uiNote="portal as of 2026-12-05")
            self.rec["tests"] = [{"date": "2026-12-05", "tenantRef": "demo-tenant-1", "result": "pass", "note": "worked"}]
        self.rec.update(extra)
        with open(self.rec_path, "w", encoding="utf-8") as f:
            json.dump(self.rec, f, indent=2)

    def audit(self, name="a1", auditor=CHECKER, date="2026-12-05", judgment="ok", label="checked-against-docs", sha=None):
        entry = {
            "record": f"knowledge/{RECORD}", "judgment": judgment, "reasoning": "Read the page. It says this.",
            "recordSha256": validate_kb.record_hash(self.rec if sha is None else sha),
        }
        if label:
            entry["recommendedLabel"] = label
        data = {
            "schema": "audit/1", "type": "audit", "id": name, "batch": "one sample record", "auditor": auditor, "date": date,
            "commit": "a" * 40, "sampleRule": "Whole batch of 1 record.", "batchSize": 1, "records": [entry],
        }
        with open(os.path.join(self.dir, "audits", name + ".json"), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def errors(self):
        return validate_kb.validate_tree(self.dir)[1]

    def close(self):
        shutil.rmtree(self.dir)


class VerifiedRuleTests(unittest.TestCase):
    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def good(self):
        self.t.set_record()
        self.t.audit()

    def assert_rejected(self, text):
        errs = self.t.errors()
        self.assertTrue(any(text in e for e in errs), f"expected an error with {text!r}, got {errs}")

    def test_control_independent_checker_with_ledger_entry_passes(self):
        self.good()
        self.assertEqual(self.t.errors(), [])

    def test_control_human_checker_passes(self):
        human = {"kind": "human", "ref": "some-reviewer"}
        self.t.set_record(checker=human)
        self.t.audit(auditor=human)
        self.assertEqual(self.t.errors(), [])

    def test_control_tested_in_tenant_passes_with_matching_recommendation(self):
        self.t.set_record(label="tested-in-tenant")
        self.t.audit(label="tested-in-tenant")
        self.assertEqual(self.t.errors(), [])

    def test_no_ledger_entry(self):
        self.t.set_record()
        self.assert_rejected("needs an audit ledger entry")

    def test_checker_is_the_author_even_with_a_ledger_entry(self):
        author = self.t.rec["authors"][0]
        self.t.set_record(checker=dict(author))
        self.t.audit(auditor=dict(author))
        self.assert_rejected("checkedBy is also an author")

    def test_author_name_with_case_spacing_and_lookalikes(self):
        ref = self.t.rec["authors"][0]["ref"]
        for variant in (ref.upper(), "  " + ref.replace(" ", "   ") + " ", ref.replace("a", "ａ")):
            who = {"kind": "agent", "ref": variant}
            self.t.set_record(checker=who)
            self.t.audit(auditor=who)
            self.assert_rejected("checkedBy is also an author")

    def test_checker_shares_a_session_id_with_an_author(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "writer thread session_01ABCDEFGHIJKLMNOP"}]
        other_words = {"kind": "agent", "ref": "a different name but session_01abcdefghijklmnop"}
        self.t.set_record(checker=other_words)
        self.t.audit(auditor=other_words)
        self.assert_rejected("shares session id")

    def test_script_cannot_check(self):
        script = {"kind": "script", "ref": "checker.py v1"}
        self.t.set_record(checker=script)
        self.t.audit(auditor=script)
        self.assert_rejected("a script cannot check")

    def test_agent_checker_without_a_session_id(self):
        vague = {"kind": "agent", "ref": "some other thread"}
        self.t.set_record(checker=vague)
        self.t.audit(auditor=vague)
        self.assert_rejected("full session id")

    def test_ledger_entry_by_someone_else(self):
        self.t.set_record()
        self.t.audit(auditor={"kind": "agent", "ref": "another session_01ZZZZZZZZZZZZZZ"})
        self.assert_rejected("auditor is the checkedBy")

    def test_ledger_judgment_not_ok(self):
        for bad in ("misleading", "wrong", "minor", "cannot-verify", "unsupported", "overstated label"):
            self.t.set_record()
            self.t.audit(judgment=bad)
            self.assert_rejected("not ok")

    def test_newer_bad_audit_beats_older_ok_audit(self):
        self.t.set_record(checked_on="2026-12-06")
        self.t.audit(name="old", date="2026-12-04")
        self.t.audit(name="new", date="2026-12-06", judgment="wrong")
        self.assert_rejected("newest audit")

    def test_ledger_entry_that_does_not_recommend_the_label(self):
        for label in (None, "unverified", "community"):
            self.t.set_record()
            self.t.audit(label=label)
            self.assert_rejected("recommendedLabel")

    def test_tested_in_tenant_needs_a_tested_recommendation(self):
        self.t.set_record(label="tested-in-tenant")
        self.t.audit(label="checked-against-docs")
        self.assert_rejected("recommendedLabel")

    def test_record_changed_after_the_audit(self):
        self.t.set_record(updated="2026-12-06", checked_on="2026-12-06")
        self.t.audit(date="2026-12-05")
        self.assert_rejected("changed")

    def test_checked_on_before_the_audit(self):
        self.t.set_record(checked_on="2026-12-01")
        self.t.audit(date="2026-12-05")
        self.assert_rejected("before the audit")

    def test_invalid_audit_file_does_not_count(self):
        self.t.set_record()
        self.t.audit()
        path = os.path.join(self.t.dir, "audits", "a1.json")
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        del data["sampleRule"]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
        self.assert_rejected("needs an audit ledger entry")

    def test_audit_naming_another_record_does_not_count(self):
        self.t.set_record()
        self.t.audit()
        path = os.path.join(self.t.dir, "audits", "a1.json")
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        data["records"][0]["record"] = "knowledge/compliance-default-for-unassigned-devices"
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
        self.assert_rejected("needs an audit ledger entry")

    # Holes found by the independent break-it review, kept as regression tests.

    def test_claim_edited_after_audit_without_a_date_bump(self):
        self.t.set_record()
        audited = json.loads(json.dumps(self.t.rec))
        self.t.audit(sha=audited)
        self.assertEqual(self.t.errors(), [])
        self.t.rec["claim"] = "A different claim than the one the auditor read."
        self.t.set_record()
        self.assert_rejected("recordSha256")

    def test_ledger_entry_without_a_hash_does_not_count(self):
        self.t.set_record()
        self.t.audit()
        path = os.path.join(self.t.dir, "audits", "a1.json")
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        del data["records"][0]["recordSha256"]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
        self.assert_rejected("recordSha256")

    def test_trailing_newline_in_a_date_cannot_hide_a_bad_audit(self):
        self.t.set_record(checked_on="2026-12-05\n")
        self.t.audit(name="a1", date="2026-12-05\n")
        self.t.audit(name="a2", date="2026-12-05", judgment="wrong", auditor={"kind": "agent", "ref": "other session_01CCCCCCCCCC"})
        errs = self.t.errors()
        self.assertTrue(errs, "a date with a newline must not pass")

    def test_session_id_with_a_letter_added(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "writer session_01ABCDEFGHIJKLMNOP"}]
        who = {"kind": "agent", "ref": "checker session_01ABCDEFGHIJKLMNOPx"}
        self.t.set_record(checker=who)
        self.t.audit(auditor=who)
        self.assert_rejected("contains an author's session id")

    def test_zero_width_character_splitting_an_id_or_name(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "writer session_01ABCDEFGHIJKLMNOP"}]
        for ref in ("checker session_01ABCDE​FGHIJKLMNOP", "writer​ session_01ABCDEFGHIJKLMNOP"):
            who = {"kind": "agent", "ref": ref}
            self.t.set_record(checker=who)
            self.t.audit(auditor=who)
            self.assertTrue(self.t.errors(), ref)

    def test_lookalike_letters_in_the_checker_name(self):
        self.t.rec["authors"] = [{"kind": "human", "ref": "writerbob"}]
        who = {"kind": "human", "ref": "writerbоb"}
        self.t.set_record(checker=who)
        self.t.audit(auditor=who)
        self.assertTrue(self.t.errors())  # a human login must be ASCII by schema
        agent = {"kind": "agent", "ref": "writerbоb session_01ZZZZZZZZZZZZ"}
        self.t.set_record(checker=agent)
        self.t.audit(auditor=agent)
        self.assert_rejected("plain ASCII")

    def test_author_session_id_written_without_the_session_prefix(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "writer 01ABCDEFGHIJKLMNOP"}]
        self.t.set_record()
        self.t.audit()
        self.assert_rejected("appears in an author's ref")

    def test_tests_and_tenant_evidence_are_covered_by_the_hash(self):
        self.t.set_record(label="tested-in-tenant")
        audited = json.loads(json.dumps(self.t.rec))
        self.t.audit(label="tested-in-tenant", sha=audited)
        self.assertEqual(self.t.errors(), [])
        self.t.rec["tests"] = [{"date": "2026-12-05", "tenantRef": "other", "result": "pass", "note": "invented"}]
        self.t.set_record(label="tested-in-tenant")
        self.t.rec["tests"] = [{"date": "2026-12-05", "tenantRef": "other", "result": "pass", "note": "invented"}]
        with open(self.t.rec_path, "w", encoding="utf-8") as f:
            json.dump(self.t.rec, f)
        self.assert_rejected("recordSha256")

    def test_lookalike_letter_in_an_author_session_id(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "worker session_01АbCdEfGhIjKlMn"}]
        who = {"kind": "agent", "ref": "session_01AbCdEfGhIjKlMn"}
        self.t.set_record(checker=who)
        self.t.audit(auditor=who)
        self.assert_rejected("author ref is not plain ASCII")

    def test_author_id_written_bare_inside_the_checker_ref(self):
        self.t.rec["authors"] = [{"kind": "agent", "ref": "worker session_01AbCdEfGhIjKlMn"}]
        who = {"kind": "agent", "ref": "session_02ZzCdEfGhIjKlMn reviewer 01AbCdEfGhIjKlMn"}
        self.t.set_record(checker=who)
        self.t.audit(auditor=who)
        self.assert_rejected("id-like text")

    def test_far_future_dates_and_a_review_that_never_comes(self):
        self.t.set_record(checked_on="9999-12-30")
        self.t.audit(date="9999-12-30")
        self.assert_rejected("in the future")
        self.t.set_record()
        self.t.rec["trust"]["nextReview"] = "9999-12-31"
        with open(self.t.rec_path, "w", encoding="utf-8") as f:
            json.dump(self.t.rec, f)
        self.t.audit()
        self.assert_rejected("later than checkedOn plus reviewEveryDays")

    def test_impossible_calendar_date(self):
        self.t.set_record(checked_on="2026-02-31")
        self.t.audit(date="2026-02-31")
        self.assert_rejected("not a real")

    def test_duplicate_key_in_an_audit_file_is_refused(self):
        self.t.set_record()
        self.t.audit()
        path = os.path.join(self.t.dir, "audits", "a1.json")
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        raw = raw.replace('"judgment": "ok"', '"judgment": "wrong", "judgment": "ok"')
        with open(path, "w", encoding="utf-8") as f:
            f.write(raw)
        self.assert_rejected("duplicate key")

    def test_unverified_and_community_records_need_no_ledger(self):
        self.assertEqual(self.t.errors(), [])
        self.t.rec["trust"] = {"label": "community"}
        with open(self.t.rec_path, "w", encoding="utf-8") as f:
            json.dump(self.t.rec, f)
        self.assertEqual(self.t.errors(), [])


if __name__ == "__main__":
    unittest.main()
