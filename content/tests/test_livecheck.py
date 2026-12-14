"""Tests for scripts/kb/livecheck.py (the live Learn page check). No network: pages come from fixture folders.
Noise cases must not be flagged, real changes must be. One end-to-end run uses fixtures for the frozen file and the live page.
Run: python3 -m unittest discover -s content/tests
"""
import hashlib
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts", "kb"))
import livecheck as L  # noqa: E402

NOISE = [
    ("space before full stop",
     "Autopilot profiles control how a device behaves during the out of box experience.",
     "Autopilot profiles control how a device behaves during the out of box experience ."),
    ("short lead-in only",
     "Do the following:\n\nSelect the profile you want to edit and save your changes before closing.",
     "Select the profile you want to edit and save your changes before closing."),
    ("menu path with pipes",
     "In the admin center, select **Devices** > **Overview** and then open the enrollment page for your tenant.",
     "In the admin center, select Devices | Overview and then open the enrollment page for your tenant."),
    ("markdown bold, code, link vs rendered",
     "Use the [Settings catalog](https://learn.microsoft.com/x) with the `Defender` policy to configure **tamper protection** for the whole tenant.",
     "Use the Settings catalog with the Defender policy to configure tamper protection for the whole tenant."),
    ("curly quotes and dashes",
     "Don't use the old policy " + chr(0x2013) + " it won't apply to devices that are enrolled through the new method.",
     "Don" + chr(0x2019) + "t use the old policy - it won" + chr(0x2019) + "t apply to devices that are enrolled through the new method."),
    ("note label added by rendering",
     "> [!NOTE]\n> The device must be connected to the internet during the first sign in to the tenant.",
     "Note The device must be connected to the internet during the first sign in to the tenant."),
]
REAL = [
    ("number changed",
     "You can assign up to 10 profiles to a single group of users in the tenant at one time.",
     "You can assign up to 11 profiles to a single group of users in the tenant at one time."),
    ("word swapped",
     "Devices are removed from the group when the rule evaluates to false for the device.",
     "Devices are removed from the group when the rule evaluates to true for the device."),
    ("short sentence changed number",
     "Maximum 10 devices per user allowed.",
     "Maximum 15 devices per user allowed."),
]


def fname(url):
    return hashlib.sha1(L.norm_url(url).encode()).hexdigest()[:12]


class Compare(unittest.TestCase):
    def test_noise_not_flagged(self):
        for name, md, live in NOISE:
            with self.subTest(name):
                cov, miss = L.compare_passage(L.md_to_text(md), live)
                self.assertTrue(cov is None or not miss, miss)

    def test_real_changes_flagged(self):
        for name, md, live in REAL:
            with self.subTest(name):
                _, miss = L.compare_passage(L.md_to_text(md), live)
                self.assertTrue(miss)

    def test_inline_table_icons_are_not_text(self):
        md = '| Reset the passwords of members of the group | :::image type="icon" source="x.svg" border="false"::: |'
        self.assertNotIn("svg", L.md_to_text(md))
        self.assertNotIn("image", L.md_to_text(md))

    def test_emoji_shortcodes_are_not_text(self):
        md = "| Reset the passwords of individual members of the group | :x: | :white_check_mark: |\nAt 10:30:45 the job runs."
        t = L.md_to_text(md)
        self.assertNotIn("check", t)
        self.assertNotIn(":x:", t)
        self.assertIn("10:30:45", t)

    def test_placeholders_in_code_match_the_live_page(self):
        md = ("For example, a prompt that says `For user <UPN>, baseline their sign-in events over 90 days to find anomalies` "
              "is far better than a prompt that says `What is risky about <UPN>?`.")
        live = ("For example, a prompt that says For user <UPN>, baseline their sign-in events over 90 days to find anomalies "
                "is far better than a prompt that says What is risky about <UPN>?.")
        _, miss = L.compare_passage(L.md_to_text(md), live)
        self.assertEqual(miss, [])
        fenced = "Run this query for the user in the workspace today:\n```kusto\nSigninLogs | where UserPrincipalName == \"<UPN>\"\n```\n"
        self.assertIn("UPN", L.md_to_text(fenced))

    def test_html_tags_outside_code_are_still_dropped(self):
        t = L.md_to_text("First line<br>second line with <strong>bold</strong> words and a `<UPN>` name.")
        self.assertNotIn("br", t.split())
        self.assertNotIn("strong", t)
        self.assertIn("UPN", t)

    def test_placeholder_fix_does_not_hide_real_changes(self):
        md = "A prompt that says `For user <UPN>, baseline sign-in events over 90 days` is better than a vague prompt."
        live = "A prompt that says For user <UPN>, baseline sign-in events over 30 days is better than a vague prompt."
        _, miss = L.compare_passage(L.md_to_text(md), live)
        self.assertTrue(miss)

    def test_underscore_names_match_the_live_page(self):
        cases = [
            ("Set the `jwt_key_type` property to `RS256` when you create the issuer in the tenant.",
             "Set the jwt_key_type property to RS256 when you create the issuer in the tenant."),
            ("Call `data_provider.save_as_table` to write the dataframe into the lake tier of the workspace.",
             "Call data_provider.save_as_table to write the dataframe into the lake tier of the workspace."),
            ("The results are written to the `stored_query_results` table for the next seven days in the workspace.",
             "The results are written to the stored_query_results table for the next seven days in the workspace."),
        ]
        for md, live in cases:
            with self.subTest(md=md):
                _, miss = L.compare_passage(L.md_to_text(md), live)
                self.assertEqual(miss, [])

    def test_emphasis_underscores_are_still_removed(self):
        self.assertEqual(L.md_to_text("this is _very_ and __really__ clear"), "this is very and really clear")
        self.assertIn("jwt_key_type", L.md_to_text("`jwt_key_type`"))

    def test_underscore_fix_does_not_hide_real_changes(self):
        md = "Set the `jwt_key_type` property to `RS256` when you create the issuer in the tenant."
        live = "Set the jwt_key_type property to ES256 when you create the issuer in the tenant."
        _, miss = L.compare_passage(L.md_to_text(md), live)
        self.assertTrue(miss)

    def test_line_ranges_with_commas(self):
        text = "\n".join("line %d" % i for i in range(1, 21))
        got, _ = L.read_lines(text, "2-3, 10")
        self.assertEqual(got, "line 2\nline 3\nline 10")
        self.assertIsNone(L.read_lines(text, "5-99")[0])
        self.assertIsNone(L.read_lines(text, "abc")[0])


class Escaping(unittest.TestCase):
    def test_annotation_cannot_start_a_new_command(self):
        rep = {"records": [{"id": "x", "file": "a,b::c.json", "scriptVerdict": "changed"}],
               "sources": [{"record": "x", "n": 1, "path": "p\n::error::boom", "lines": "1", "verdict": "changed", "why": "w"}]}
        lines = L.annotations(rep)
        for line in lines:
            self.assertNotIn("\n", line)
            self.assertTrue(line.startswith("::notice ") or line.startswith("::warning "))
        # a command only counts at the start of a line, and data can never start a new line
        self.assertEqual(len(lines), 2)


class Hostile(unittest.TestCase):
    """A pull request controls the record text, so nothing in it may reach the log as a command or a path."""

    def run_hostile(self, rec, pins=None):
        with tempfile.TemporaryDirectory() as t:
            rf = os.path.join(t, "r.json")
            json.dump(rec, open(rf, "w"))
            out = os.path.join(t, "out")
            rep, md = L.run([rf], pins or {}, out, fixtures=os.path.join(t, "none"))
            ann = "\n".join(L.annotations(rep, out))
            outside = os.path.exists(os.path.join(t, "x.txt")) or os.path.exists(os.path.join(t, "pwn"))
            return rep, md, ann, outside

    def test_newlines_and_commands_in_every_field(self):
        evil = "x\n::add-mask::secret\n::stop-commands::abc"
        rec = {"type": "knowledge", "id": evil, "sources": [
            {"pin": "p\n::error::a", "path": "a\n::error::boom", "lines": "1\n::warning::z", "url": "u\n::error::q"}]}
        rep, md, ann, _ = self.run_hostile(rec)
        for text in (md, ann):
            for line in text.split("\n"):
                self.assertFalse(line.startswith("::add-mask") or line.startswith("::stop-commands")
                                 or line.startswith("::error"), line)
        for line in ann.split("\n"):
            self.assertTrue(line.startswith("::notice ") or line.startswith("::warning "), line)

    def test_record_id_cannot_leave_the_output_folder(self):
        rec = {"type": "knowledge", "id": "../../pwn", "sources": [
            {"pin": "memdocs-1", "path": "intune/a.md", "lines": "1", "url": "https://learn.microsoft.com/intune/a"}]}
        rep, md, ann, outside = self.run_hostile(rec, {"memdocs-1": {"id": "memdocs-1", "repo": "merill/memdocs", "commit": "c" * 40}})
        self.assertFalse(outside)
        self.assertEqual(rep["sources"][0]["verdict"], "baseline-error")

    def test_non_string_url_is_reported_and_the_run_continues(self):
        for bad in (None, 5, ["x"]):
            rec = {"type": "knowledge", "id": "ok-1", "sources": [
                {"pin": "none", "path": "a.md", "lines": "1", "url": bad},
                {"pin": "none", "path": "b.md", "lines": "1", "url": "https://learn.microsoft.com/intune/b"}]}
            rep, md, ann, _ = self.run_hostile(rec)
            self.assertEqual(len(rep["sources"]), 2)
            self.assertEqual(rep["sources"][0]["verdict"], "baseline-error")

    def test_pin_repo_must_be_on_the_allow_list(self):
        rec = {"type": "knowledge", "id": "ok-1", "sources": [
            {"pin": "mine", "path": "a.md", "lines": "1", "url": "https://learn.microsoft.com/intune/a"}]}
        rep, md, ann, _ = self.run_hostile(rec, {"mine": {"id": "mine", "repo": "someone/else", "commit": "c" * 40}})
        self.assertEqual(rep["sources"][0]["verdict"], "baseline-error")
        self.assertIn("allow-list", rep["sources"][0]["note"])


class EndToEnd(unittest.TestCase):
    def test_unchanged_changed_gone_capture(self):
        frozen = ("---\nms.date: 05/29/2025\n---\n# Title\n\n"
                  "You can assign up to 10 profiles to a single group of users in the tenant at one time.\n")
        url_ok = "https://learn.microsoft.com/intune/a"
        url_changed = "https://learn.microsoft.com/intune/b"
        url_gone = "https://learn.microsoft.com/intune/c"
        live_ok = ('<html><head><meta name="ms.date" content="05/29/2025"></head><body>'
                   "<p>You can assign up to 10 profiles to a single group of users in the tenant at one time.</p></body></html>")
        live_changed = live_ok.replace("10 profiles", "11 profiles").replace("05/29/2025", "06/01/2025")
        with tempfile.TemporaryDirectory() as t:
            fx = os.path.join(t, "fx")
            os.makedirs(os.path.join(fx, "raw"))
            os.makedirs(os.path.join(fx, "live"))
            pins = {"memdocs-1": {"id": "memdocs-1", "repo": "merill/memdocs", "commit": "c" * 40},
                    "live-plain-x": {"id": "live-plain-x", "pinKind": "live-capture"}}
            for path in ("intune/a.md", "intune/b.md", "intune/c.md"):
                raw = "%s/merill/memdocs/%s/%s" % (L.RAW, "c" * 40, path)
                open(os.path.join(fx, "raw", fname(raw)), "w").write(frozen)
            open(os.path.join(fx, "live", fname(url_ok)), "w").write(live_ok)
            open(os.path.join(fx, "live", fname(url_changed)), "w").write(live_changed)
            open(os.path.join(fx, "live", fname(url_gone) + ".gone"), "w").write("")
            rec = {"type": "knowledge", "id": "rec-1", "sources": [
                {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": url_ok},
                {"pin": "memdocs-1", "path": "intune/b.md", "lines": "6", "url": url_changed},
                {"pin": "memdocs-1", "path": "intune/c.md", "lines": "6", "url": url_gone},
                {"pin": "live-plain-x", "path": "x.md", "lines": "1", "url": "https://learn.microsoft.com/x"}]}
            rf = os.path.join(t, "rec-1.json")
            json.dump(rec, open(rf, "w"))
            rep, md = L.run([rf], pins, os.path.join(t, "out"), fixtures=fx)
            self.assertEqual([s["verdict"] for s in rep["sources"]],
                             ["unchanged", "changed", "page-gone", "skipped-capture"])
            self.assertEqual(rep["records"][0]["scriptVerdict"], "page-gone")
            self.assertTrue(os.path.exists(os.path.join(t, "out", "diffs", "rec-1__2.txt")))
            self.assertIn("rec-1", md)

    def test_baseline_pin_derives_the_page_address_from_the_path(self):
        header = ("---\nsource: https://learn.microsoft.com/entra/identity/x\nread_on: 2026-12-12\n"
                  "learn_updated_at: 2026-12-10T00:00:00.0000000Z\nsha256: abc\n---\n")
        sentence = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
        baseline = header + "# Title\n\n" + sentence + "\n"
        url = "https://learn.microsoft.com/entra/identity/x"
        live = '<html><head></head><body><p>%s</p></body></html>' % sentence
        with tempfile.TemporaryDirectory() as t:
            fx = os.path.join(t, "fx")
            os.makedirs(os.path.join(fx, "raw"))
            os.makedirs(os.path.join(fx, "live"))
            pins = {"b-1": {"id": "b-1", "repo": "Gnuminator/m365-baselines", "commit": "d" * 40}}
            raw = "%s/Gnuminator/m365-baselines/%s/%s" % (L.RAW, "d" * 40, "entra/identity/x.md")
            open(os.path.join(fx, "raw", fname(raw)), "w").write(baseline)
            open(os.path.join(fx, "live", fname(url)), "w").write(live)
            rec = {"type": "knowledge", "id": "rec-b", "sources": [
                {"pin": "b-1", "path": "entra/identity/x.md", "lines": "9", "url": url},
                {"pin": "b-1", "path": "entra/identity/x.md", "lines": "9", "url": "https://learn.microsoft.com/entra/identity/other"}]}
            rf = os.path.join(t, "rec-b.json")
            json.dump(rec, open(rf, "w"))
            rep, _ = L.run([rf], pins, os.path.join(t, "out"), fixtures=fx)
            self.assertEqual(rep["sources"][0]["verdict"], "unchanged")
            self.assertNotIn("urlNote", rep["sources"][0])
            self.assertIn("urlNote", rep["sources"][1])

    def test_frozen_source_is_history_once_the_record_cites_the_baseline_for_that_page(self):
        sentence = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
        frozen = "---\nms.date: 05/29/2025\n---\n# Title\n\n" + sentence + "\n"
        baseline = "---\nsource: x\n---\n# Title\n\n" + sentence + "\n"
        url = "https://learn.microsoft.com/intune/a"
        url_other = "https://learn.microsoft.com/intune/b"
        live_ok = '<html><head><meta name="ms.date" content="06/01/2025"></head><body><p>%s</p></body></html>' % sentence
        with tempfile.TemporaryDirectory() as t:
            fx = os.path.join(t, "fx")
            os.makedirs(os.path.join(fx, "raw"))
            os.makedirs(os.path.join(fx, "live"))
            pins = {"memdocs-1": {"id": "memdocs-1", "repo": "merill/memdocs", "commit": "c" * 40},
                    "b-1": {"id": "b-1", "repo": "Gnuminator/m365-baselines", "commit": "d" * 40},
                    "live-plain-x": {"id": "live-plain-x", "pinKind": "live-capture"}}
            for path in ("intune/a.md", "intune/b.md"):
                open(os.path.join(fx, "raw", fname("%s/merill/memdocs/%s/%s" % (L.RAW, "c" * 40, path))), "w").write(frozen)
            open(os.path.join(fx, "raw", fname("%s/Gnuminator/m365-baselines/%s/intune/a.md" % (L.RAW, "d" * 40))), "w").write(baseline)
            for u in (url, url_other):
                open(os.path.join(fx, "live", fname(u)), "w").write(live_ok)
            rec = {"type": "knowledge", "id": "rec-s", "sources": [
                {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": url},       # date differs, would be "changed"
                {"pin": "b-1", "path": "intune/a.md", "lines": "6", "url": url},
                {"pin": "memdocs-1", "path": "intune/b.md", "lines": "6", "url": url_other},  # other page: still checked
                {"pin": "live-plain-x", "path": "x.md", "lines": "1", "url": url}]}          # a capture is not touched
            rf = os.path.join(t, "rec-s.json")
            json.dump(rec, open(rf, "w"))
            rep, _ = L.run([rf], pins, os.path.join(t, "out"), fixtures=fx)
            self.assertEqual([s["verdict"] for s in rep["sources"]],
                             ["superseded", "unchanged", "changed", "skipped-capture"])
            self.assertEqual(rep["records"][0]["scriptVerdict"], "changed")  # driven by the other page only

    def _supersede_run(self, baseline_text, baseline_path="intune/a.md", live_sentence=None):
        sentence = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
        frozen = "---\nms.date: 05/29/2025\n---\n# Title\n\n" + sentence + "\n"
        url = "https://learn.microsoft.com/intune/a"
        live = '<html><head><meta name="ms.date" content="06/01/2025"></head><body><p>%s</p></body></html>' % (live_sentence or sentence)
        with tempfile.TemporaryDirectory() as t:
            fx = os.path.join(t, "fx")
            os.makedirs(os.path.join(fx, "raw"))
            os.makedirs(os.path.join(fx, "live"))
            pins = {"memdocs-1": {"id": "memdocs-1", "repo": "merill/memdocs", "commit": "c" * 40},
                    "b-1": {"id": "b-1", "repo": "Gnuminator/m365-baselines", "commit": "d" * 40}}
            open(os.path.join(fx, "raw", fname("%s/merill/memdocs/%s/intune/a.md" % (L.RAW, "c" * 40))), "w").write(frozen)
            open(os.path.join(fx, "raw", fname("%s/Gnuminator/m365-baselines/%s/%s" % (L.RAW, "d" * 40, baseline_path))), "w").write(baseline_text)
            open(os.path.join(fx, "live", fname(url)), "w").write(live)
            rec = {"type": "knowledge", "id": "rec-t", "sources": [
                {"pin": "memdocs-1", "path": "intune/a.md", "lines": "6", "url": url},
                {"pin": "b-1", "path": baseline_path, "lines": "6", "url": url}]}
            rf = os.path.join(t, "rec-t.json")
            json.dump(rec, open(rf, "w"))
            rep, _ = L.run([rf], pins, os.path.join(t, "out"), fixtures=fx)
            return [s["verdict"] for s in rep["sources"]], rep["records"][0]["scriptVerdict"]

    def test_a_failing_baseline_source_keeps_the_record_red(self):
        sentence = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
        # The live page now says 11, so the baseline source (and the record) must fail even though the frozen one is history.
        verdicts, record = self._supersede_run("---\nsource: x\n---\n# Title\n\n" + sentence + "\n",
                                               live_sentence=sentence.replace("10 profiles", "11 profiles"))
        self.assertEqual(verdicts, ["superseded", "changed"])
        self.assertEqual(record, "changed")

    def test_a_baseline_source_for_another_page_does_not_silence_the_frozen_source(self):
        sentence = "You can assign up to 10 profiles to a single group of users in the tenant at one time."
        # The baseline source names page a in its url but its path points at page z: it must not supersede anything.
        verdicts, record = self._supersede_run("---\nsource: x\n---\n# Title\n\n" + sentence + "\n", baseline_path="intune/z.md")
        self.assertEqual(verdicts[0], "changed")
        self.assertNotIn("superseded", verdicts)


if __name__ == "__main__":
    unittest.main()
