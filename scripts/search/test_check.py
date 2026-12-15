import os
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import check  # noqa: E402
import fixtures  # noqa: E402


class CheckTest(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.mkdtemp()
        self.root = fixtures.make_root(self.td)
        self.url = "https://learn.microsoft.com/intune/demo/limits"

    def run_check(self, quote, url=None):
        return check.check_one(self.root, url or self.url, quote)

    def test_exact_quote_passes_with_markdown_and_case_folding(self):
        r = self.run_check("each user can enroll up to 15 devices by default.")
        self.assertTrue(r["ok"])
        r = self.run_check("Device limit | 15 | Per user")
        self.assertTrue(r["ok"])

    def test_reports_line_numbers(self):
        r = self.run_check("Each user can enroll up to 15 devices by default.")
        self.assertEqual(r["lines"][0], r["lines"][1])
        self.assertGreater(r["lines"][0], 12)

    def test_spliced_quote_is_rejected(self):
        r = self.run_check("Each user can enroll up to 15 devices by default. Changing the limit does not remove devices that are already enrolled.")
        self.assertFalse(r["ok"])
        self.assertIn("SPLICED", r["reason"])

    def test_ellipsis_is_rejected(self):
        self.assertFalse(self.run_check("Each user can enroll ... by default")["ok"])
        self.assertFalse(self.run_check("Each user can enroll [...] by default")["ok"])

    def test_changed_number_is_rejected(self):
        r = self.run_check("Each user can enroll up to 16 devices by default.")
        self.assertFalse(r["ok"])
        self.assertIn("NOT FOUND", r["reason"])

    def test_quote_cut_inside_a_word_or_number_is_rejected(self):
        """Review finding on PR 586: a truncated number must not pass."""
        for q in ("Each user can enroll up to 1",
                  "5 devices by default. The limit applies",
                  "Each user can enroll up to 15 device",
                  "ach user can enroll up to 15 devices"):
            r = self.run_check(q)
            self.assertFalse(r["ok"], q)

    def test_quote_may_stop_before_or_start_after_punctuation(self):
        self.assertTrue(self.run_check("Each user can enroll up to 15 devices by default")["ok"])
        self.assertTrue(self.run_check("user can enroll up to 15 devices by default. The limit applies per user")["ok"])

    def test_a_later_valid_occurrence_is_found_after_a_partial_one(self):
        page = os.path.join(self.root, "intune", "demo", "limits.md")
        with open(page, "a", encoding="utf-8") as f:
            f.write("\nYou can set up to 150 devices here. You can set up to 15 devices here.\n")
        self.assertTrue(self.run_check("You can set up to 15 devices here")["ok"])
        self.assertFalse(self.run_check("You can set up to 1")["ok"])

    def test_reordered_words_are_rejected(self):
        self.assertFalse(self.run_check("By default each user can enroll up to 15 devices.")["ok"])

    def test_short_quote_and_missing_page(self):
        self.assertFalse(self.run_check("up to 15")["ok"])
        self.assertIn("PAGE NOT FOUND", self.run_check("a b c d e", "https://learn.microsoft.com/intune/demo/none")["reason"])

    def test_path_traversal_in_url_is_not_a_page(self):
        self.assertFalse(self.run_check("Each user can enroll up to 15 devices", "../../etc/passwd")["ok"])

    def test_every_passage_in_the_index_passes_the_checker(self):
        """Property test: any stored prose or callout passage, quoted whole, must pass the checker."""
        out = os.path.join(self.td, "i.sqlite")
        build.build(self.root, out, "x")
        db = sqlite3.connect(out)
        self.addCleanup(db.close)
        n = 0
        for text, url in db.execute("SELECT p.text, g.url FROM passages p JOIN pages g ON g.id=p.page_id WHERE p.kind IN ('prose','callout')"):
            n += 1
            self.assertTrue(check.check_one(self.root, url, text)["ok"], text)
        self.assertGreater(n, 0)


if __name__ == "__main__":
    unittest.main()
