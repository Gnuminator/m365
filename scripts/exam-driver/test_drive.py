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

    def test_same_question(self):
        self.assertTrue(drive.same_question("configure compliance policy for android devices", "Compliance policy android devices configure now"))
        self.assertFalse(drive.same_question("configure compliance policy for android devices", "something else entirely"))


if __name__ == "__main__":
    unittest.main()
