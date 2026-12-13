"""Tests for scripts/kb/migrate_to_baselines.py. No network: frozen text comes from a cache folder, the baselines
from a temp folder. Run: python3 -m unittest discover -s content/tests
"""
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts", "kb"))
import migrate_to_baselines as M  # noqa: E402

S1 = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
S2 = "Devices are removed from the group when the rule evaluates to false for the device."
HEADER = "---\nsource: https://learn.microsoft.com/intune/a\nread_on: 2026-12-12\n---\n"


def frozen_text():
    return "---\nms.date: 05/29/2025\n---\n# Title\n\n" + S1 + "\n\n" + S2 + "\n"


class Pieces(unittest.TestCase):
    def test_page_path(self):
        self.assertEqual(M.page_path("https://learn.microsoft.com/en-us/intune/a/b?view=x#c"), "intune/a/b.md")
        self.assertEqual(M.page_path("https://learn.microsoft.com/intune/a/"), "intune/a.md")
        self.assertIsNone(M.page_path("https://example.com/intune/a"))
        self.assertIsNone(M.page_path("https://learn.microsoft.com/intune/../x"))

    def test_quote_is_exact_and_short(self):
        line = "word " * 100
        q = M.cut_quote(line)
        self.assertLessEqual(len(q), 300)
        self.assertIn(q, line)

    def test_quote_never_contains_an_em_or_en_dash(self):
        en, em = chr(0x2013), chr(0x2014)
        q = M.cut_quote("Use the policy to block legacy sign in " + en + " it is not recommended for new tenants of any size.")
        self.assertEqual(q, "Use the policy to block legacy sign in")
        self.assertIsNone(M.cut_quote("Short " + em + " text"))
        self.assertIsNone(M.cut_quote("| 2. Egress " + en + " table row |"))

    def test_text_edit_keeps_everything_else(self):
        new = {"pin": "p", "path": "a.md", "lines": "1", "quote": "x", "url": "https://learn.microsoft.com/a", "changes": "reworded"}
        spread = ('{\n  "type": "knowledge",\n  "tags": ["a", "b"],\n  "sources": [\n    {\n      "pin": "o",\n      "path": "a.md",\n'
                  '      "url": "https://learn.microsoft.com/a",\n      "changes": "reworded"\n    }\n  ],\n  "z": 1\n}\n')
        compact = ('{\n  "type": "knowledge",\n  "sources": [\n    {"pin": "o", "path": "a.md", "url": "https://learn.microsoft.com/a", '
                   '"changes": "reworded"}\n  ],\n  "z": [1, 2]\n}\n')
        for raw in (spread, compact):
            out = M.append_sources_text(raw, [new])
            before, after = json.loads(raw), json.loads(out)
            self.assertEqual(after["sources"], before["sources"] + [new])
            before["sources"] = after["sources"] = None
            self.assertEqual(before, after)
            self.assertTrue(out.endswith("  ],\n  \"z\": 1\n}\n") or out.endswith('  "z": [1, 2]\n}\n'))


class Migrate(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.mkdtemp()
        self.addCleanup(lambda: __import__("shutil").rmtree(self.t))
        self.base = os.path.join(self.t, "base")
        os.makedirs(os.path.join(self.base, "intune"))
        self.cache = os.path.join(self.t, "cache")
        os.makedirs(os.path.join(self.cache, "memdocs-1", "intune"))
        open(os.path.join(self.cache, "memdocs-1", "intune", "a.md"), "w").write(frozen_text())
        self.pins = {"memdocs-1": {"id": "memdocs-1", "repo": "merill/memdocs", "commit": "c" * 40},
                     "m365-baselines-x": {"id": "m365-baselines-x", "repo": "Gnuminator/m365-baselines", "commit": "d" * 40}}
        self.frozen = M.Frozen(self.cache, offline=True)

    def run_one(self, baseline_body, lines="6-9"):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + baseline_body)
        rec = {"type": "knowledge", "id": "rec-1", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": lines, "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        return rec, res, did

    def test_same_text_migrates_with_new_line_numbers_and_quote(self):
        rec, res, did = self.run_one("# Title\n\nNew intro line that was added above the passage on the page.\n\n" + S1 + "\n\n" + S2 + "\n")
        self.assertTrue(did)
        self.assertEqual(res[0]["verdict"], "migrate")
        new = rec["sources"][-1]
        self.assertEqual(new["pin"], "m365-baselines-x")
        self.assertEqual(new["path"], "intune/a.md")
        self.assertEqual(new["lines"], "9-11")  # 4 header lines, then title, blank, intro, blank: S1 is line 9, S2 line 11
        self.assertIn(new["quote"], S1 + " " + S2 + "\n")
        self.assertEqual(rec["sources"][0]["pin"], "memdocs-1")  # old source is kept

    def test_split_mode_gives_each_sentence_its_own_line_and_exact_quote(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(
            HEADER + "# Title\n\n- **" + S1 + "** See [more](x).\n\nOther text.\n\n" + S2 + "\n")
        rec = {"type": "knowledge", "id": "rec-s", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6-9", "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {}, True)
        self.assertTrue(did)
        new = rec["sources"][1:]
        self.assertEqual(len(new), 2)
        self.assertEqual([n["lines"] for n in new], ["7", "11"])
        lines = (HEADER + "# Title\n\n- **" + S1 + "** See [more](x).\n\nOther text.\n\n" + S2 + "\n").split("\n")
        for n in new:
            self.assertIn(n["quote"], lines[int(n["lines"]) - 1])
        self.assertIn(S1, new[0]["quote"])
        self.assertEqual(new[1]["quote"], S2)

    def test_split_mode_two_sentences_on_one_line_give_two_sources_and_a_second_run_adds_none(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + "# Title\n\n" + S1 + " " + S2 + "\n")
        rec = {"type": "knowledge", "id": "rec-o", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6-9", "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {}, True)
        self.assertTrue(did)
        self.assertEqual([n["quote"] for n in rec["sources"][1:]], [S1, S2])
        res2, did2 = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {}, True)
        self.assertFalse(did2)

    def test_split_mode_leaves_a_sentence_that_wraps_two_lines_alone(self):
        words = S1.split()
        wrapped = " ".join(words[:8]) + "\n" + " ".join(words[8:])
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + "# Title\n\n" + wrapped + "\n\n" + S2 + "\n")
        rec = {"type": "knowledge", "id": "rec-w", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6-9", "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {}, True)
        self.assertFalse(did)
        self.assertEqual(res[0]["verdict"], "drift")
        self.assertEqual(len(rec["sources"]), 1)

    def test_changed_sentence_is_drift_and_writes_nothing(self):
        rec, res, did = self.run_one("# Title\n\n" + S1.replace("10 profiles", "11 profiles") + "\n\n" + S2 + "\n")
        self.assertFalse(did)
        self.assertEqual(res[0]["verdict"], "drift")
        self.assertEqual(len(rec["sources"]), 1)
        self.assertTrue(res[0]["missing"])

    def test_missing_baseline_page(self):
        rec = {"type": "knowledge", "id": "rec-2", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6-9", "url": "https://learn.microsoft.com/intune/zzz", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertEqual(res[0]["verdict"], "no-baseline")
        self.assertFalse(did)

    def test_frozen_path_cannot_leave_the_cache_folder(self):
        online = M.Frozen(self.cache, offline=False)  # a bad path must be refused before any network or file access
        pin = self.pins["memdocs-1"]
        for bad in ("../../evil.md", "/etc/passwd", "a/../../b.md", "a//b.md", "a\nb.md"):
            self.assertIsNone(online.get(pin, bad), bad)
        self.assertIsNone(online.get({"id": "../x", "repo": "merill/memdocs", "commit": "c" * 40}, "intune/a.md"))
        self.assertFalse(os.path.exists(os.path.join(self.t, "evil.md")))

    def test_a_source_that_is_not_an_object_does_not_crash(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + "# Title\n\n" + S1 + "\n\n" + S2 + "\n")
        rec = {"type": "knowledge", "id": "rec-3", "sources": ["text", None, 5, {
            "pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertTrue(did)
        self.assertEqual([r["verdict"] for r in res], ["migrate"])

    def test_two_sources_on_one_page_one_migrates_one_drifts_and_stays_visible(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(
            HEADER + "# Title\n\n" + S1 + "\n\n" + S2.replace("false", "true") + "\n")
        url = "https://learn.microsoft.com/intune/a"
        rec = {"type": "knowledge", "id": "rec-4", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": url, "changes": "reworded"},
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "8", "url": url, "changes": "reworded"}]}
        # A page is migrated as a whole: the matching source is held back because its neighbour on the page drifted,
        # so live-check keeps checking both frozen sources and the drift stays visible.
        for _ in (1, 2):
            res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
            self.assertEqual([r["verdict"] for r in res], ["held", "drift"])
            self.assertFalse(did)
            self.assertEqual(len(rec["sources"]), 2)

    def test_two_sources_on_one_page_both_match_and_both_migrate(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + "# Title\n\n" + S1 + "\n\n" + S2 + "\n")
        url = "https://learn.microsoft.com/intune/a"
        rec = {"type": "knowledge", "id": "rec-5", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": url, "changes": "reworded"},
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "8", "url": url, "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertEqual([r["verdict"] for r in res], ["migrate", "migrate"])
        self.assertTrue(did)
        self.assertEqual([s["pin"] for s in rec["sources"]], ["memdocs-1", "memdocs-1", "m365-baselines-x", "m365-baselines-x"])
        res2, did2 = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertEqual([r["verdict"] for r in res2], ["already", "already"])
        self.assertFalse(did2)

    def test_verified_record_is_left_alone(self):
        open(os.path.join(self.base, "intune", "a.md"), "w").write(HEADER + "# Title\n\n" + S1 + "\n\n" + S2 + "\n")
        rec = {"type": "knowledge", "id": "rec-v", "trust": {"label": "checked-against-docs"}, "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": "https://learn.microsoft.com/intune/a", "changes": "reworded"}]}
        res, did = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertEqual([r["verdict"] for r in res], ["verified-skip"])
        self.assertFalse(did)
        self.assertEqual(len(rec["sources"]), 1)

    def test_second_run_does_nothing(self):
        rec, res, did = self.run_one("# Title\n\n" + S1 + "\n\n" + S2 + "\n")
        self.assertTrue(did)
        res2, did2 = M.migrate_record(rec, self.pins, self.pins["m365-baselines-x"], self.frozen, self.base, {})
        self.assertFalse(did2)
        self.assertEqual({r["verdict"] for r in res2}, {"already"})


if __name__ == "__main__":
    unittest.main()
