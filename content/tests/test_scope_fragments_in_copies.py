"""Pin scope fragments (content/kb-pin-scope/<pin id>/<name>.txt) must survive in the throwaway copies of content/
that the other test files build. A record PR that uses a fragment must pass preflight, so the copies have to carry the
fragment folder, and a record whose path is inside a fragment must validate there.
Run: python3 -m unittest discover -s content/tests
"""
import os
import shutil
import sys
import tempfile
import unittest
from unittest import mock

CONTENT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, CONTENT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_live_capture_pin  # noqa: E402
import test_overview_kind  # noqa: E402
import test_validate_audits  # noqa: E402
import test_validate_kb  # noqa: E402
import test_verified_rule  # noqa: E402

PIN_ID = "memdocs-sample"
OUTSIDE = "mem/fragment-only-page.md"


class FragmentScopeTests(unittest.TestCase):
    def setUp(self):
        self.t = test_overview_kind.Tree()
        self.addCleanup(self.t.close)
        self.t.rec["sources"][0]["path"] = OUTSIDE
        self.t.save()

    def add_fragment(self, text):
        folder = os.path.join(self.t.dir, "kb-pin-scope", PIN_ID)
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, "pr-test.txt"), "w", encoding="utf-8") as f:
            f.write(text)

    def test_control_a_path_outside_the_pin_scope_fails_without_a_fragment(self):
        errs = self.t.errors()
        self.assertTrue(any("outside the pin's pathScope" in e for e in errs), errs)

    def test_a_path_named_in_a_fragment_passes_in_the_copy(self):
        self.add_fragment("# added for this test\n" + OUTSIDE + "\n")
        self.assertEqual(self.t.errors(), [])


class CopiesCarryFragmentsTests(unittest.TestCase):
    """Each test file that copies content/ must copy the fragment folder as well."""

    def setUp(self):
        self.fake = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.fake)
        for part in ("schema", "kb", "registry", "vocab", "audits"):
            os.symlink(os.path.join(CONTENT, part), os.path.join(self.fake, part))
        folder = os.path.join(self.fake, "kb-pin-scope", PIN_ID)
        os.makedirs(folder)
        with open(os.path.join(folder, "pr-test.txt"), "w", encoding="utf-8") as f:
            f.write(OUTSIDE + "\n")

    def check(self, module):
        with mock.patch.object(module, "CONTENT", self.fake):
            tree = module.Tree()
        self.addCleanup(shutil.rmtree, tree.dir)
        carried = os.path.join(tree.dir, "kb-pin-scope", PIN_ID, "pr-test.txt")
        self.assertTrue(os.path.isfile(carried), f"{module.__name__}: fragment folder not copied")

    def test_overview_kind(self):
        self.check(test_overview_kind)

    def test_live_capture_pin(self):
        self.check(test_live_capture_pin)

    def test_verified_rule(self):
        self.check(test_verified_rule)

    def test_validate_kb(self):
        self.check(test_validate_kb)

    def test_validate_audits(self):
        with mock.patch.object(test_validate_audits, "CONTENT", self.fake):
            tree = test_validate_audits.Tree()
        self.addCleanup(shutil.rmtree, tree.dir)
        self.assertTrue(os.path.isfile(os.path.join(tree.dir, "kb-pin-scope", PIN_ID, "pr-test.txt")))


class NoCopierLeftOutTests(unittest.TestCase):
    def test_every_test_file_that_copies_the_content_folder_mentions_the_fragment_folder(self):
        here = os.path.dirname(os.path.abspath(__file__))
        missing = []
        for name in sorted(os.listdir(here)):
            if not name.endswith(".py") or name == os.path.basename(__file__):
                continue
            with open(os.path.join(here, name), encoding="utf-8") as f:
                text = f.read()
            if "copytree(os.path.join(CONTENT" in text and "kb-pin-scope" not in text:
                missing.append(name)
        self.assertEqual(missing, [], "these test files copy content/ but not kb-pin-scope")


if __name__ == "__main__":
    unittest.main()
