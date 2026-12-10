"""Tests for the live-capture pin type in content/schema/source-pin.schema.json and content/validate_kb.py.
A live capture pins verbatim text of one live Learn page that exists in no repo copy. It has no repo and no commit,
but needs the page address, the fetch day, the SHA-256 of the stored text and exactly one file in pathScope.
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

PIN_ID = "live-sample-page-2026-12-09"
FILE = "live-sample-page-2026-12-09.md"
BASE = "compliance-policy-portal-location"
FACT = "managed-device-compliance-state-values"


def capture_pin():
    return {
        "schema": "source-pin/1", "type": "source-pin", "id": PIN_ID, "pinKind": "live-capture",
        "pages": [
            {"url": "https://learn.microsoft.com/en-us/intune/intune-service/protect/device-compliance-get-started", "msDate": "2026-07-15"},
            {"url": "https://learn.microsoft.com/windows/deployment/windows-subscription-activation"},
        ],
        "fetchedAt": "2026-12-09", "sha256": "ab" * 32,
        "storage": "project shared folder, live-sample-page-2026-12-09.md (private)",
        "status": "live", "pathScope": [FILE], "licence": "not-yet-known", "licenceCheck": "assumption",
        "attribution": {
            "credit": "Microsoft Learn page text, copyright Microsoft Corporation. The captured text is private and not for republication. Not endorsed by Microsoft.",
            "sourceUrl": "https://learn.microsoft.com/",
            "changeNotice": "Statements were extracted and reworded. This is not Microsoft's text.",
        },
    }


class Tree:
    def __init__(self):
        self.dir = tempfile.mkdtemp()
        for part in ("schema", "kb", "registry", "vocab", "audits"):
            shutil.copytree(os.path.join(CONTENT, part), os.path.join(self.dir, part))
        # Pin scope fragments are part of the pin scope, so a copy of the real tree must carry them too.
        if os.path.isdir(os.path.join(CONTENT, "kb-pin-scope")):
            shutil.copytree(os.path.join(CONTENT, "kb-pin-scope"), os.path.join(self.dir, "kb-pin-scope"))
        self.pin = capture_pin()
        self.pin_path = os.path.join(self.dir, "kb", "pins", PIN_ID + ".json")
        self.rec_path = os.path.join(self.dir, "kb", "samples", "knowledge", BASE + ".json")
        self.fact_path = os.path.join(self.dir, "kb", "samples", "facts", FACT + ".json")
        with open(self.rec_path, encoding="utf-8") as f:
            self.rec = json.load(f)
        with open(self.fact_path, encoding="utf-8") as f:
            self.fact = json.load(f)
        self.rec["sources"][0]["pin"] = PIN_ID
        self.rec["sources"][0]["path"] = FILE
        self.save()

    def save(self):
        for path, obj in ((self.pin_path, self.pin), (self.rec_path, self.rec), (self.fact_path, self.fact)):
            with open(path, "w", encoding="utf-8") as f:
                json.dump(obj, f, indent=2)

    def errors(self):
        return validate_kb.validate_tree(self.dir)[1]

    def close(self):
        shutil.rmtree(self.dir)


class LiveCapturePinTests(unittest.TestCase):
    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def assert_error(self, text):
        errs = self.t.errors()
        self.assertTrue(any(text in e for e in errs), f"expected an error containing {text!r}, got {errs}")

    def test_control_a_good_capture_pin_and_a_record_citing_it_pass(self):
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_capture_needs_a_sha256(self):
        del self.t.pin["sha256"]
        self.t.save()
        self.assert_error("sha256")

    def test_sha256_must_be_64_hex_characters(self):
        self.t.pin["sha256"] = "abc"
        self.t.save()
        self.assert_error("sha256")

    def test_real_capture_cannot_use_a_placeholder_hash(self):
        self.t.pin["sha256"] = "0" * 64
        self.t.save()
        self.assert_error("real SHA-256")

    def test_capture_needs_the_page_address_and_fetch_day(self):
        pages = self.t.pin.pop("pages")
        self.t.save()
        self.assert_error("missing pages")
        self.t.pin["pages"] = pages
        del self.t.pin["fetchedAt"]
        self.t.save()
        self.assert_error("fetchedAt")

    def test_a_non_microsoft_page_needs_a_publisher_that_is_not_microsoft(self):
        self.t.pin["pages"].append({"url": "https://developer.android.com/google/play/integrity/verdicts"})
        self.t.save()
        self.assert_error("is not on learn.microsoft.com. Set publisher")
        self.t.pin["pages"][-1]["publisher"] = "microsoft-learn"
        self.t.save()
        self.assert_error("is not on learn.microsoft.com. Set publisher")
        self.t.pin["pages"][-1]["publisher"] = "other"
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_a_learn_page_may_not_claim_another_publisher(self):
        self.t.pin["pages"][0]["publisher"] = "blog"
        self.t.save()
        self.assert_error("on learn.microsoft.com, so publisher must be microsoft-learn")

    def test_a_page_must_be_https(self):
        self.t.pin["pages"] = [{"url": "http://example.com/x", "publisher": "other"}]
        self.t.save()
        self.assert_error("does not match")

    def test_a_third_party_page_is_allowed_in_any_record_label(self):
        self.t.pin["pages"].append({"url": "https://developer.android.com/google/play/integrity/verdicts", "publisher": "other"})
        self.t.rec["sources"][0]["url"] = "https://developer.android.com/google/play/integrity/verdicts"
        for label in ("unverified", "community"):
            self.t.rec["trust"] = {"label": label}
            self.t.save()
            self.assertEqual(self.t.errors(), [])

    def test_a_checked_record_may_mix_a_third_party_page_with_a_microsoft_source(self):
        self.t.pin["pages"].append({"url": "https://developer.android.com/google/play/integrity/verdicts", "publisher": "other"})
        self.t.rec["sources"].append(dict(self.t.rec["sources"][0], url="https://developer.android.com/google/play/integrity/verdicts"))
        self.t.rec["trust"] = {"label": "checked-against-docs", "checkedOn": "2026-12-01", "checkedBy": {"kind": "human", "ref": "someone"},
                               "method": "read", "nextReview": "2027-06-01"}
        self.t.save()
        self.assertFalse([e for e in self.t.errors() if "Microsoft source" in e or "third-party" in e])

    def test_a_record_cannot_be_checked_on_third_party_pages_alone(self):
        self.t.pin["pages"].append({"url": "https://developer.android.com/google/play/integrity/verdicts", "publisher": "other"})
        self.t.rec["sources"][0]["url"] = "https://developer.android.com/google/play/integrity/verdicts"
        self.t.rec["trust"] = {"label": "checked-against-docs", "checkedOn": "2026-12-01", "checkedBy": {"kind": "human", "ref": "someone"},
                               "method": "read", "nextReview": "2027-06-01"}
        self.t.save()
        self.assert_error("needs at least one Microsoft source")

    def test_capture_pages_must_not_be_empty(self):
        self.t.pin["pages"] = []
        self.t.save()
        self.assert_error("needs at least 1 item")

    def test_capture_may_list_several_pages(self):
        self.t.pin["pages"].append({"url": "https://learn.microsoft.com/windows/deployment/usmt/usmt-overview", "msDate": "2025-03-27"})
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_record_url_must_be_a_listed_page(self):
        self.t.rec["sources"][0]["url"] = "https://learn.microsoft.com/some/other-page"
        self.t.save()
        self.assert_error("is not one of the pages listed in live capture")

    def test_record_url_matches_with_or_without_the_en_us_part(self):
        self.t.rec["sources"][0]["url"] = "https://learn.microsoft.com/en-us/intune/intune-service/protect/device-compliance-get-started/"
        self.t.save()
        self.assertEqual(self.t.errors(), [])

    def test_capture_must_say_licence_not_yet_known(self):
        self.t.pin["licence"] = "CC-BY-4.0"
        self.t.pin["licenceCheck"] = "read"
        self.t.save()
        self.assert_error("Set licence to not-yet-known and licenceCheck to assumption")

    def test_capture_credit_must_say_not_for_republication(self):
        self.t.pin["attribution"]["credit"] = "Microsoft Learn page text, copyright Microsoft Corporation."
        self.t.save()
        self.assert_error("not for republication")

    def test_capture_may_not_be_a_folder(self):
        self.t.pin["pathScope"] = ["some-dir/"]
        self.t.save()
        self.assert_error("not a folder")
        self.t.pin["pathScope"] = ["some-dir"]
        self.t.save()
        self.assert_error("not a folder")

    def test_capture_may_not_carry_repo_dates(self):
        self.t.pin["retrieved"] = "2026-12-09"
        self.t.pin["lastSeenLive"] = "2026-12-09"
        self.t.save()
        self.assert_error("a live capture has no retrieved")
        self.assert_error("a live capture has no lastSeenLive")

    def test_capture_needs_a_storage_label(self):
        del self.t.pin["storage"]
        self.t.save()
        self.assert_error("storage")

    def test_capture_may_not_carry_a_repo_or_commit(self):
        self.t.pin["repo"] = "MicrosoftDocs/memdocs"
        self.t.pin["commit"] = "1" * 40
        self.t.save()
        self.assert_error("a live capture has no")

    def test_capture_covers_exactly_one_file(self):
        self.t.pin["pathScope"] = [FILE, "other-page.md"]
        self.t.save()
        self.assert_error("pins exactly one file")

    def test_record_may_not_cite_another_file_through_a_capture(self):
        self.t.rec["sources"][0]["path"] = "some-other-file.md"
        self.t.save()
        self.assert_error("outside the pin's pathScope")

    def test_fetch_day_cannot_be_in_the_future(self):
        self.t.pin["fetchedAt"] = "2999-01-01"
        self.t.save()
        self.assert_error("is in the future")

    def test_a_fact_may_not_cite_a_capture(self):
        self.t.fact["source"]["pin"] = PIN_ID
        self.t.fact["source"]["path"] = FILE
        self.t.save()
        self.assert_error("stay repo-only")

    def test_repo_pin_may_not_carry_capture_fields(self):
        self.t.pin.update({"repo": "MicrosoftDocs/memdocs", "branch": "main", "commit": "1" * 40,
                           "retrieved": "2026-12-09", "lastSeenLive": "2026-12-09"})
        del self.t.pin["pinKind"]
        self.t.pin["pathScope"] = [FILE]
        self.t.save()
        self.assert_error("belongs to live captures only")

    def test_unknown_pin_kind_is_rejected(self):
        self.t.pin["pinKind"] = "screenshot"
        self.t.save()
        self.assert_error("is not one of")

    def test_repo_pins_keep_their_old_rules(self):
        pin = copy.deepcopy(self.t.pin)
        for key in ("pinKind", "pages", "fetchedAt", "sha256", "storage"):
            pin.pop(key, None)
        pin.update({"repo": "MicrosoftDocs/memdocs", "branch": "main", "commit": "1" * 40,
                    "retrieved": "2026-12-09", "lastSeenLive": "2026-12-09"})
        self.t.pin = pin
        self.t.save()
        self.assertEqual(self.t.errors(), [])
        del self.t.pin["commit"]
        self.t.save()
        self.assert_error("commit")


if __name__ == "__main__":
    unittest.main()
