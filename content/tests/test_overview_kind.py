"""Tests for the overview record kind in content/schema/knowledge.schema.json and content/validate_kb.py.
An overview answers: what is it, when do I use it, the main steps, what do I need first, where do people get caught.
Each test breaks one rule, and one control proves the good case passes.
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

BASE = "compliance-policy-portal-location"
GOTCHA = "compliance-default-for-unassigned-devices"
STAMP = {
    "status": "checked", "date": "2026-12-09", "method": "pc-script-v1", "verdict": "unchanged",
    "reportSha": "a" * 64, "checkedBy": {"kind": "script", "ref": "livecheck.py v1"}, "sourcesChecked": 3,
}


def overview_block():
    return {
        "asOf": {"sourceSnapshot": "2026-09-02 (frozen copy)", "liveCheck": {"status": "not-yet-done", "note": "Learn not reachable from the cloud session."}},
        "docsDisagree": ["None found in the pages read."],
        "whatItIs": "A sample feature.",
        "whenToUse": ["When you need the sample."],
        "alternatives": [{"name": "Other way", "useWhen": "When the sample does not fit."}],
        "steps": ["Open the portal.", "Create the thing."],
        "prerequisites": ["A role that can create it."],
        "pitfalls": [{"text": "Unassigned devices are treated by a tenant setting.", "record": "knowledge/" + GOTCHA}],
    }


class Tree:
    def __init__(self):
        self.dir = tempfile.mkdtemp()
        for part in ("schema", "kb", "registry", "vocab", "audits"):
            shutil.copytree(os.path.join(CONTENT, part), os.path.join(self.dir, part))
        # Pin scope fragments are part of the pin scope, so a copy of the real tree must carry them too.
        if os.path.isdir(os.path.join(CONTENT, "kb-pin-scope")):
            shutil.copytree(os.path.join(CONTENT, "kb-pin-scope"), os.path.join(self.dir, "kb-pin-scope"))
        self.rec_path = os.path.join(self.dir, "kb", "samples", "knowledge", BASE + ".json")
        with open(self.rec_path, encoding="utf-8") as f:
            self.rec = json.load(f)
        self.rec["kind"] = "overview"
        self.rec["overview"] = overview_block()
        self.save()

    def save(self):
        with open(self.rec_path, "w", encoding="utf-8") as f:
            json.dump(self.rec, f, indent=2)

    def errors(self):
        return validate_kb.validate_tree(self.dir)[1]

    def close(self):
        shutil.rmtree(self.dir)


class OverviewKindTests(unittest.TestCase):
    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def assert_error(self, text):
        errs = self.t.errors()
        self.assertTrue(any(text in e for e in errs), f"expected an error containing {text!r}, got {errs}")

    def test_a_good_draft_overview_passes(self):
        self.assertEqual(self.t.errors(), [])

    def test_overview_kind_needs_the_overview_block(self):
        del self.t.rec["overview"]
        self.t.save()
        self.assert_error("missing overview")

    def test_overview_block_is_only_for_overview_kind(self):
        self.t.rec["kind"] = "gotcha"
        self.t.save()
        self.assert_error("only for records of kind overview")

    def test_unknown_field_in_the_overview_block_is_rejected(self):
        self.t.rec["overview"]["tips"] = ["extra"]
        self.t.save()
        self.assert_error("unknown field tips")

    def test_each_required_part_must_be_there(self):
        for part in ("asOf", "docsDisagree", "whatItIs", "whenToUse", "steps", "prerequisites", "pitfalls"):
            with self.subTest(part=part):
                rec = copy.deepcopy(self.t.rec)
                del self.t.rec["overview"][part]
                self.t.save()
                self.assert_error(f"missing {part}")
                self.t.rec = rec
                self.t.save()

    def test_docs_disagree_cannot_be_an_empty_list(self):
        self.t.rec["overview"]["docsDisagree"] = []
        self.t.save()
        self.assert_error("needs at least 1 item")

    def test_as_of_needs_a_snapshot_and_a_live_check_line(self):
        for part in ("sourceSnapshot", "liveCheck"):
            with self.subTest(part=part):
                rec = copy.deepcopy(self.t.rec)
                del self.t.rec["overview"]["asOf"][part]
                self.t.save()
                self.assert_error(f"missing {part}")
                self.t.rec = rec
                self.t.save()

    def test_a_pitfall_needs_text_and_a_well_formed_record_link(self):
        self.t.rec["overview"]["pitfalls"] = [{"record": "knowledge/" + GOTCHA}]
        self.t.save()
        self.assert_error("missing text")
        self.t.rec["overview"]["pitfalls"] = [{"text": "x", "record": "Knowledge/Bad Id"}]
        self.t.save()
        self.assert_error("does not match")

    def test_a_pitfall_record_must_exist(self):
        self.t.rec["overview"]["pitfalls"][0]["record"] = "knowledge/no-such-gotcha"
        self.t.rec["related"] = ["knowledge/" + GOTCHA, "knowledge/no-such-gotcha"]
        self.t.save()
        self.assert_error("overview.pitfalls[0].record points at knowledge/no-such-gotcha, which does not exist")

    def test_a_pitfall_record_must_also_be_in_related(self):
        self.t.rec["related"] = []
        self.t.save()
        self.assert_error("must also be listed in related")

    def test_an_alternative_may_link_a_record_that_exists_and_is_in_related(self):
        self.t.rec["overview"]["alternatives"] = [{"name": "x", "useWhen": "y", "record": "knowledge/" + GOTCHA}]
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_an_alternative_record_must_exist_and_be_in_related(self):
        self.t.rec["overview"]["alternatives"] = [{"name": "x", "useWhen": "y", "record": "knowledge/no-such-gotcha"}]
        self.t.save()
        self.assert_error("overview.alternatives[0].record points at knowledge/no-such-gotcha, which does not exist")
        self.t.rec["overview"]["alternatives"] = [{"name": "x", "useWhen": "y", "record": "knowledge/" + GOTCHA}]
        self.t.rec["related"] = []
        self.t.save()
        self.assert_error("overview.alternatives[0].record knowledge/" + GOTCHA + " must also be listed in related")

    def test_the_service_list_in_the_schema_covers_the_overview_ids(self):
        sch = json.load(open(os.path.join(os.path.dirname(__file__), "..", "schema", "common.schema.json"), encoding="utf-8"))
        enum = set(sch["$defs"]["services"]["items"]["enum"])
        vocab = json.load(open(os.path.join(os.path.dirname(__file__), "..", "vocab", "services.json"), encoding="utf-8"))
        self.assertLessEqual(enum, {s["id"] for s in vocab["services"]})
        for sid in ("windows-client", "windows-update", "defender-xdr", "defender-office-365", "defender-cloud-apps", "m365-apps", "onedrive", "sentinel", "m365-copilot"):
            self.assertIn(sid, enum)

    def publish_with(self, stamp):
        self.t.rec["status"] = "published"
        self.t.rec["trust"] = {"label": "community"}
        self.t.rec["overview"]["asOf"]["liveCheck"] = stamp
        self.t.save()

    def test_published_or_in_review_needs_a_checked_live_check(self):
        for status in ("published", "in-review"):
            with self.subTest(status=status):
                self.t.rec["status"] = status
                self.t.rec["trust"] = {"label": "community"}
                self.t.save()
                self.assert_error("liveCheck.status: must be 'checked'")

    def test_published_with_a_complete_stamp_passes(self):
        self.publish_with(copy.deepcopy(STAMP))
        self.assertEqual(self.t.errors(), [])

    def test_a_checked_stamp_needs_every_part(self):
        for part in ("date", "method", "verdict", "reportSha", "checkedBy", "sourcesChecked"):
            with self.subTest(part=part):
                stamp = copy.deepcopy(STAMP)
                del stamp[part]
                self.publish_with(stamp)
                self.assert_error(f"missing {part}")

    def test_a_draft_may_say_the_live_check_is_not_done(self):
        self.t.rec["status"] = "draft"
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_the_old_plain_text_live_check_is_rejected(self):
        self.t.rec["overview"]["asOf"]["liveCheck"] = "not yet done"
        self.t.save()
        self.assert_error("liveCheck: must be object")

    def test_stamp_date_and_report_sha_must_be_well_formed(self):
        stamp = copy.deepcopy(STAMP)
        stamp["date"] = "9 Dec 2026"
        stamp["reportSha"] = "abc"
        self.publish_with(stamp)
        self.assert_error("liveCheck.date")
        self.assert_error("liveCheck.reportSha")

    def test_a_script_may_not_stamp_a_changed_page(self):
        stamp = copy.deepcopy(STAMP)
        stamp["verdict"] = "changed-still-true"
        self.publish_with(stamp)
        self.assert_error("liveCheck.checkedBy.kind")
        stamp["checkedBy"] = {"kind": "agent", "ref": "checker session_01ZZZZZZZZZZZZZZZZZZ"}
        self.publish_with(stamp)
        self.assertEqual(self.t.errors(), [])

    def test_the_live_check_may_not_be_by_an_author(self):
        author = self.t.rec["authors"][0]["ref"]
        stamp = copy.deepcopy(STAMP)
        stamp["verdict"] = "changed-fixed"
        stamp["checkedBy"] = {"kind": "agent", "ref": author}
        self.publish_with(stamp)
        self.assert_error("checkedBy is also an author")

    def test_a_stamp_dated_in_the_future_is_rejected(self):
        stamp = copy.deepcopy(STAMP)
        stamp["date"] = "2999-01-01"
        self.publish_with(stamp)
        self.assert_error("is in the future")

    def test_old_kinds_still_pass_and_unknown_kinds_still_fail(self):
        self.t.rec["kind"] = "gotcha"
        del self.t.rec["overview"]
        self.t.save()
        self.assertEqual(self.t.errors(), [])
        self.t.rec["kind"] = "tutorial"
        self.t.save()
        self.assert_error("is not one of")


if __name__ == "__main__":
    unittest.main()
