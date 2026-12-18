import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive  # noqa: E402


def data(texts, kind="single", groups=1, stem="Which setting applies here"):
    return {"options": [{"i": i, "text": t, "checkbox": kind == "multi"} for i, t in enumerate(texts)],
            "stem": stem, "kind": kind, "groups": groups}


class DriveTest(unittest.TestCase):
    def test_fingerprint_ignores_solution_feedback(self):
        plain = {"stem": "Which?", "options": [{"text": "Alpha"}, {"text": "Beta"}]}
        solved = {"stem": "Which?", "options": [{"text": "Alpha This answer is incorrect"},
                                                {"text": "Beta This answer is correct."}]}
        other = {"stem": "Which one else?", "options": [{"text": "Alpha"}, {"text": "Beta"}]}
        self.assertEqual(drive.fingerprint(plain), drive.fingerprint(solved))
        self.assertNotEqual(drive.fingerprint(plain), drive.fingerprint(other))

    def test_still_on_question_uses_the_stem_only(self):
        a = {"stem": "Which?", "options": [{"text": "Alpha"}, {"text": "Beta"}]}
        b = {"stem": "Which?", "options": [{"text": "Alpha selected"}, {"text": "Beta"}]}
        c = {"stem": "Next one?", "options": [{"text": "Alpha"}, {"text": "Beta"}]}
        d = {"stem": "Which?", "options": [{"text": "Alpha"}, {"text": "Beta"}, {"text": "Gamma"}]}
        self.assertTrue(drive.still_on_question(a, b))
        self.assertFalse(drive.still_on_question(a, c))
        self.assertFalse(drive.still_on_question(a, d))  # same stem, different option count

    def test_launch_gives_a_plain_error_when_chrome_closes(self):
        class Boom:
            class chromium:  # noqa: N801
                @staticmethod
                def launch_persistent_context(*a, **k):
                    raise RuntimeError("Target page, context or browser has been closed")
        with self.assertRaises(SystemExit) as cm:
            drive.launch(os.path.join(tempfile.mkdtemp(), "profile"), Boom)
        self.assertIn("another Chrome is still", str(cm.exception))

    def test_stated_count(self):
        self.assertEqual(drive.stated_count("Choose two answers."), 2)
        self.assertEqual(drive.stated_count("Select 3 options"), 3)
        self.assertIsNone(drive.stated_count("Select all that apply"))

    def test_multi_without_count_is_handed_over(self):
        q, why = drive.build_question(1, data(["a", "b"], "multi", stem="Select all that apply"))
        self.assertIsNone(q)
        self.assertIn("count", why)

    def test_grid_duplicates_and_many_options_are_handed_over(self):
        self.assertIsNone(drive.build_question(1, data(["Yes", "No", "Yes", "No"], groups=2))[0])
        self.assertIsNone(drive.build_question(1, data(["Yes", "No", "Yes", "No"]))[0])
        self.assertIsNone(drive.build_question(1, data(["o%d" % i for i in range(17)]))[0])

    def test_single_is_built(self):
        q, why = drive.build_question(3, data(["alpha", "beta"]))
        self.assertEqual(q["select"], 1)
        self.assertEqual(list(q["options"]), ["A", "B"])

    def test_shared_run(self):
        self.assertTrue(drive.shared_run("you must enroll the device in intune first", "Q: you must enroll the device in intune first?"))
        self.assertFalse(drive.shared_run("devices need an enrollment", "totally different words in this sentence here"))

    def test_gap_list_counts_only_our_answers_and_has_no_question_text(self):
        rows = [(1, "B", "right", "B", "A fact in our words", "https://learn.microsoft.com/x"),
                (2, "A", "wrong", "C", "Another fact", ""),
                (3, "-", "handed over (your answer: right)", "D", "Third fact", "")]
        out = drive.render_gap_list(rows)
        self.assertIn("Our own answers: 1 right of 2. 1 handed to a human.", out)
        self.assertIn("| 2 | A | wrong | C | Another fact |  |", out)

    def test_copied_fact_is_detected(self):
        private = "Which setting stops users enrolling more than five devices in the tenant today"
        self.assertTrue(drive.shared_run("Setting stops users enrolling more than five devices", private))
        self.assertFalse(drive.shared_run("A device cap limits enrollment per person", private))

    def test_same_question(self):
        self.assertTrue(drive.same_question("configure compliance policy for android devices", "Compliance policy android devices configure now"))
        self.assertFalse(drive.same_question("configure compliance policy for android devices", "something else entirely"))


class AnswerFlowTest(unittest.TestCase):
    """answer_one with a stubbed claude CLI on a tiny fake baselines tree."""

    def setUp(self):
        import tempfile
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "search"))
        import build
        import fixtures
        self.td = tempfile.mkdtemp()
        self.root = fixtures.make_root(self.td)
        self.index = os.path.join(self.td, "i.sqlite")
        build.build(self.root, self.index, "x")
        self.url = None
        for dp, _, fn in os.walk(self.root):
            for f in fn:
                if f.endswith(".md") and dp != self.root:
                    with open(os.path.join(dp, f), encoding="utf-8") as h:
                        for line in h:
                            if line.startswith("source: "):
                                self.url = line.split(" ", 1)[1].strip()
        self.q = {"id": 1, "type": "single", "select": 1,
                  "stem": "Contoso enrolls devices. What is the default device limit per user?",
                  "options": {"A": "5", "B": "15"}}
        self.calls = []
        self.orig = drive.ask_claude
        self.addCleanup(lambda: setattr(drive, "ask_claude", self.orig))

    def script(self, replies):
        it = iter(replies)

        def fake(prompt):
            self.calls.append(prompt)
            return next(it)
        drive.ask_claude = fake

    def test_search_round_then_answer(self):
        good = "Each user can enroll up to 15 devices by default."
        self.script([{"queries": ["device limit default"]},
                     {"status": "need_search", "queries": ["enroll up to devices"]},
                     {"status": "answered", "answer": ["B"], "confidence": "high",
                      "evidence": [{"option": "B", "url": self.url, "quote": good}]}])
        res = drive.answer_one(self.q, self.index, self.root, self.td)
        self.assertEqual(res["status"], "ANSWERED")
        self.assertEqual(len(self.calls), 3)
        self.assertIn("Extra search", self.calls[2])

    def test_failed_quote_is_repaired_once(self):
        self.script([{"queries": []},
                     {"status": "answered", "answer": ["B"], "confidence": "high",
                      "evidence": [{"option": "B", "url": self.url, "quote": "Each user can enroll up to 15 devices at most."}]},
                     {"status": "answered", "answer": ["B"], "confidence": "high",
                      "evidence": [{"option": "B", "url": self.url, "quote": "Each user can enroll up to 15 devices by default."}]}])
        res = drive.answer_one(self.q, self.index, self.root, self.td)
        self.assertEqual(res["status"], "ANSWERED")
        self.assertIn("closest real lines", self.calls[-1])

    def test_relabelled_table_row_finds_the_real_row_for_repair(self):
        import exam
        rows = exam.nearest_lines(self.root, self.url, "Setting: Device limit; Default: 15")
        self.assertTrue(rows)
        self.assertIn("| Device limit | 15 | Per user |", rows[0])

    def test_relabelled_table_row_is_repaired_by_copying_the_row(self):
        row = "| Device limit | 15 | Per user |"
        self.script([{"queries": []},
                     {"status": "answered", "answer": ["B"], "confidence": "high",
                      "evidence": [{"option": "B", "url": self.url, "quote": "Setting: Device limit; Default: 15; Notes: Per user"}]},
                     {"status": "answered", "answer": ["B"], "confidence": "high",
                      "evidence": [{"option": "B", "url": self.url, "quote": row}]}])
        res = drive.answer_one(self.q, self.index, self.root, self.td)
        self.assertEqual(res["status"], "ANSWERED")
        self.assertIn("Device limit | 15", self.calls[-1])

    def test_never_answered_without_passing_quote(self):
        bad = {"status": "answered", "answer": ["B"], "confidence": "high",
               "evidence": [{"option": "B", "url": self.url, "quote": "Each user can enroll up to 99 devices by default."}]}
        self.script([{"queries": []}, bad, bad])
        res = drive.answer_one(self.q, self.index, self.root, self.td)
        self.assertEqual(res["status"], "NOT COVERED")

    def test_phrasings_use_the_asking_sentence_and_leave_scenario_out_of_options(self):
        import exam
        stem = "Contoso runs many Windows laptops and uses Intune for years. Which remote action updates antivirus signatures?"
        self.assertEqual(exam.question_sentence(stem), "Which remote action updates antivirus signatures?")
        opt = exam.phrasings_for(stem, "Quick scan")
        self.assertGreaterEqual(len(opt), 5)
        self.assertFalse(any("Contoso" in p for p in opt))


if __name__ == "__main__":
    unittest.main()
