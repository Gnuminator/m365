"""Tests for the audit ledger rules in content/validate_kb.py.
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

REAL_AUDIT = "slice1-knowledge-2026-12-03"


class Tree:
    """A throwaway copy of content/ with the audits folder."""

    def __init__(self):
        self.dir = tempfile.mkdtemp()
        for part in ("schema", "kb", "registry", "audits", "vocab"):
            shutil.copytree(os.path.join(CONTENT, part), os.path.join(self.dir, part))
        # Pin scope fragments are part of the pin scope, so a copy of the real tree must carry them too.
        if os.path.isdir(os.path.join(CONTENT, "kb-pin-scope")):
            shutil.copytree(os.path.join(CONTENT, "kb-pin-scope"), os.path.join(self.dir, "kb-pin-scope"))

    def audit_path(self, name):
        return os.path.join(self.dir, "audits", name + ".json")

    def read(self, name=REAL_AUDIT):
        with open(self.audit_path(name), encoding="utf-8") as f:
            return json.load(f)

    def write(self, name, data):
        with open(self.audit_path(name), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def result(self):
        notes = []
        count, errs = validate_kb.validate_tree(self.dir, notes)
        return errs, notes

    def close(self):
        shutil.rmtree(self.dir)


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.t = Tree()
        self.addCleanup(self.t.close)

    def changed(self, edit, name=REAL_AUDIT):
        data = self.t.read()
        edit(data)
        self.t.write(name, data)
        return self.t.result()[0]

    def test_real_audit_is_valid_and_counts_print(self):
        errs, notes = self.t.result()
        self.assertEqual(errs, [])
        files = [n for n in os.listdir(os.path.join(self.t.dir, "audits")) if n.endswith(".json")]
        judgments = 0
        for n in files:
            with open(os.path.join(self.t.dir, "audits", n), encoding="utf-8") as f:
                judgments += len(json.load(f)["records"])
        self.assertTrue(any(n.startswith(f"audits: {len(files)} audit(s), {judgments} judgment(s): ") for n in notes), notes)

    def test_no_audits_folder_is_fine(self):
        shutil.rmtree(os.path.join(self.t.dir, "audits"))
        errs, notes = self.t.result()
        # A missing folder is not an error in itself. Verified records then lose their ledger, which is an error by design.
        self.assertEqual([e for e in errs if "needs an audit ledger entry" not in e], [])
        self.assertFalse(any(n.startswith("audits:") for n in notes))

    def test_unknown_judgment_is_rejected(self):
        errs = self.changed(lambda d: d["records"][0].update(judgment="right"))
        self.assertTrue(any("'right' is not one of" in e for e in errs), errs)

    def test_overstated_label_is_a_judgment(self):
        errs = self.changed(lambda d: d["records"][0].update(judgment="overstated label"))
        self.assertEqual(errs, [])

    def test_auditor_may_not_be_an_author_of_a_sampled_record(self):
        with open(os.path.join(self.t.dir, "kb", "knowledge", "ca-grant-controls-all-or-one.json"), encoding="utf-8") as f:
            author = json.load(f)["authors"][0]["ref"]
        errs = self.changed(lambda d: d["auditor"].update(ref=author.upper()))
        self.assertTrue(any("may not audit its own record" in e for e in errs), errs)

    def test_empty_sample_is_rejected(self):
        errs = self.changed(lambda d: d.update(records=[]))
        self.assertTrue(any("needs at least 1 item" in e for e in errs), errs)

    def test_unknown_record_is_rejected(self):
        errs = self.changed(lambda d: d["records"][0].update(record="knowledge/no-such-record"))
        self.assertTrue(any("does not exist" in e for e in errs), errs)

    def test_record_audited_twice_is_rejected(self):
        errs = self.changed(lambda d: d["records"].append(copy.deepcopy(d["records"][0])))
        self.assertTrue(any("audited more than once" in e for e in errs), errs)

    def test_sample_larger_than_batch_is_rejected(self):
        errs = self.changed(lambda d: d.update(batchSize=3))
        self.assertTrue(any("batchSize is 3" in e for e in errs), errs)

    def test_audited_and_not_audited_is_rejected(self):
        errs = self.changed(lambda d: d.update(notAudited=[d["records"][0]["record"]]))
        self.assertTrue(any("both audited and listed as not audited" in e for e in errs), errs)

    def test_id_must_equal_file_name(self):
        data = self.t.read()
        self.t.write("other-name", data)
        errs, _ = self.t.result()
        self.assertTrue(any("other-name.json: id must equal the file name" in e for e in errs), errs)

    def test_unknown_field_and_bad_commit_are_rejected(self):
        errs = self.changed(lambda d: d.update(extra=1, commit="abc"))
        self.assertTrue(any("unknown field extra" in e for e in errs), errs)
        self.assertTrue(any("$.commit" in e for e in errs), errs)

    def test_stray_file_is_rejected(self):
        with open(os.path.join(self.t.dir, "audits", "notes.md"), "w", encoding="utf-8") as f:
            f.write("x")
        errs, _ = self.t.result()
        self.assertTrue(any("is not where an audit may live" in e for e in errs), errs)


if __name__ == "__main__":
    unittest.main()
