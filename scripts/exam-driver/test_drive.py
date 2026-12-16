import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive  # noqa: E402


def data(texts, kind="single", groups=1, stem="Which setting applies here"):
    return {"options": [{"i": i, "text": t, "checkbox": kind == "multi"} for i, t in enumerate(texts)],
            "stem": stem, "kind": kind, "groups": groups}


class DriveTest(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
