import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ask  # noqa: E402
import build  # noqa: E402
import fixtures  # noqa: E402


class AskTest(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.mkdtemp()
        self.root = fixtures.make_root(self.td)
        self.out = os.path.join(self.td, "i.sqlite")
        build.build(self.root, self.out, "x")
        self.db = ask.open_index(self.out)
        self.addCleanup(self.db.close)

    def test_finds_default_in_prose_and_row(self):
        verdict, hits = ask.run(self.db, ["default device limit per user"])
        self.assertTrue(verdict.startswith("FOUND"))
        kinds = {h["kind"] for h in hits if h["coverage"] >= ask.STRONG}
        self.assertIn("prose", kinds)
        self.assertIn("row", kinds)

    def test_finds_callout(self):
        _, hits = ask.run(self.db, ["does changing the limit remove enrolled devices"])
        self.assertTrue(any(h["kind"] == "callout" for h in hits))

    def test_code_layer_finds_flag(self):
        _, hits = ask.run(self.db, ["--flag"], kinds=("code",))
        self.assertEqual(len(hits), 1)

    def test_not_covered_needs_five_phrasings(self):
        v, _ = ask.run(self.db, ["quantum teleportation of printers"])
        self.assertTrue(v.startswith("INCONCLUSIVE"))
        v, _ = ask.run(self.db, ["quantum teleportation printers", "printers teleport", "teleportation settings",
                                 "quantum printer", "teleport feature"])
        self.assertTrue(v.startswith("NOT COVERED"))

    def test_long_question_with_filler_is_possible_not_not_covered(self):
        """Regression from the MD-102 round 11 smoke test: filler words must not turn a near hit into a gap."""
        q = ["Could you tell the administrator what the default limit for devices is for every single user in the tenant"]
        v, _ = ask.run(self.db, q * 5)
        self.assertFalse(v.startswith("NOT COVERED"), v)

    def test_hits_cite_url_lines_and_date(self):
        _, hits = ask.run(self.db, ["group limit tenant"])
        out = ask.render("v", hits, self.db, 3)
        self.assertIn("https://learn.microsoft.com/intune/demo/limits", out)
        self.assertIn("lines ", out)
        self.assertIn("2026-12-10", out)
        self.assertIn("PREVIEW", out)

    def test_no_internal_ids_in_output(self):
        _, hits = ask.run(self.db, ["group limit tenant"])
        out = ask.render("v", hits, self.db, 3)
        self.assertNotIn("passage id", out.lower())
        self.assertNotIn("rowid", out.lower())

    def test_operator_characters_in_question_do_not_break_search(self):
        v, _ = ask.run(self.db, ['what is "device" AND NOT (limit) OR * -x'])
        self.assertTrue(isinstance(v, str))

    def test_product_word_is_detected(self):
        ts, _ = ask.search(self.db, "intune device limit", ("prose",), None, 3)
        self.assertIn("intune", ts)


if __name__ == "__main__":
    unittest.main()
