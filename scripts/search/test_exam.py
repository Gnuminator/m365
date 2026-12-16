import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import exam  # noqa: E402
import fixtures  # noqa: E402

URL = "https://learn.microsoft.com/intune/demo/{}".format
QUOTE = "Each user can enroll up to 15 devices by default."


class ExamTest(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.mkdtemp()
        self.root = fixtures.make_root(self.td)
        self.out = os.path.join(self.td, "i.sqlite")
        build.build(self.root, self.out, "x")
        self.url = None
        for dp, _, fn in os.walk(self.root):
            for f in fn:
                if f.endswith(".md") and dp != self.root:
                    with open(os.path.join(dp, f), encoding="utf-8") as h:
                        for line in h:
                            if line.startswith("source: "):
                                self.url = line.split(" ", 1)[1].strip()
        self.qs = [{"id": 1, "type": "single", "select": 1, "stem": "What is the default device limit per user?",
                    "options": {"A": "5", "B": "15"}},
                   {"id": 2, "type": "multi", "select": 2, "stem": "Pick two", "options": {"A": "x", "B": "y", "C": "z"}}]

    def test_phrasings_at_least_five(self):
        self.assertGreaterEqual(len(exam.phrasings_for("What is the default device limit per user?")), 5)

    def test_prepare_makes_packets(self):
        packets, _ = exam.prepare(exam.load_questions(self._write(self.qs)), self.out)
        self.assertEqual(len(packets), 2)
        self.assertIn("B", packets[0]["options"])

    def test_finalize_accepts_good_quote(self):
        ans = [{"id": 1, "status": "answered", "answer": ["B"], "confidence": "high",
                "evidence": [{"option": "B", "url": self.url, "quote": QUOTE}]}]
        res = exam.finalize(self.qs, ans, self.root)
        self.assertEqual(res[0]["status"], "ANSWERED")
        self.assertEqual(res[1]["status"], "NOT COVERED")

    def test_finalize_rejects_bad_quote_and_missing_option_quote(self):
        ans = [{"id": 1, "status": "answered", "answer": ["B"], "evidence": [
                {"option": "B", "url": self.url, "quote": "Each user can enroll up to 99 devices by default."}]},
               {"id": 2, "status": "answered", "answer": ["A", "B"], "evidence": [
                {"option": "A", "url": self.url, "quote": QUOTE}]}]
        res = exam.finalize(self.qs, ans, self.root)
        self.assertEqual(res[0]["status"], "NOT COVERED")
        self.assertEqual(res[1]["status"], "NOT COVERED")
        self.assertIn("no passing quote for B", res[1]["why"])

    def test_wrong_count_is_not_covered(self):
        ans = [{"id": 2, "status": "answered", "answer": ["A"], "evidence": [
                {"option": "A", "url": self.url, "quote": QUOTE}]}]
        res = exam.finalize(self.qs, ans, self.root)
        self.assertEqual(res[1]["status"], "NOT COVERED")

    def test_single_quote_must_belong_to_chosen_option(self):
        ans = [{"id": 1, "status": "answered", "answer": ["A"], "evidence": [
                {"option": "B", "url": self.url, "quote": QUOTE}]}]
        res = exam.finalize(self.qs, ans, self.root)
        self.assertEqual(res[0]["status"], "NOT COVERED")

    def test_refuses_output_in_git_tree(self):
        with self.assertRaises(SystemExit):
            exam.guard_output(os.path.dirname(os.path.abspath(__file__)))

    def _write(self, data):
        p = os.path.join(self.td, "q.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump(data, f)
        return p


if __name__ == "__main__":
    unittest.main()
