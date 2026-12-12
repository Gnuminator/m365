"""Tests for scripts/kb/baseline_fetch.py. No network: pages come from a fake fetch function.
Run: python3 -m unittest discover -s content/tests
"""
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts", "kb"))
import baseline_fetch as B  # noqa: E402

PAGE = "---\ntitle: Test page\nupdated_at: 2026-12-10T18:45:00Z\ncanonicalUrl: https://learn.microsoft.com/en-us/intune/x\n---\r\n\r\n# Test page\r\n\r\nSome text.  \r\n"
URL = "https://learn.microsoft.com/intune/device-management/x"


def md(body=PAGE, etag='"e1"', status=200, ctype="text/markdown; charset=utf-8", final=None):
    return B.Response(status, {"etag": etag, "last-modified": "Sat, 05 Dec 2026 08:32:47 GMT", "content-type": ctype},
                      body.encode("utf-8"), final or URL)


class Fake:
    def __init__(self, *responses):
        self.responses, self.calls = list(responses), []

    def __call__(self, url, headers):
        self.calls.append((url, dict(headers)))
        return self.responses.pop(0) if len(self.responses) > 1 else self.responses[0]


def run(urls, out, fake, **kw):
    return B.run(urls, out, fetch=fake, delay=0, sleep=lambda s: None, now=lambda: "2026-12-12", **kw)


class UrlRules(unittest.TestCase):
    def test_normalise(self):
        self.assertEqual(B.normalise_url("https://learn.microsoft.com/en-us/Intune/A/B/?view=x#h"),
                         "https://learn.microsoft.com/intune/a/b")

    def test_rejects_other_hosts_and_odd_paths(self):
        for bad in ["http://learn.microsoft.com/intune/x", "https://evil.example/intune/x",
                    "https://learn.microsoft.com/intune/../etc/passwd", "https://learn.microsoft.com/",
                    "https://u:p" + chr(64) + "learn.microsoft.com/intune/x", "https://learn.microsoft.com:8443/intune/x",
                    "https://learn.microsoft.com/intune/a b", "ftp://learn.microsoft.com/intune/x"]:
            self.assertIsNone(B.normalise_url(bad), bad)

    def test_file_path_stays_inside_out(self):
        self.assertEqual(B.file_for(URL, "/o"), "/o/intune/device-management/x.md")


class Fetching(unittest.TestCase):
    def test_new_page_is_written_with_header(self):
        with tempfile.TemporaryDirectory() as d:
            rep = run([URL], d, Fake(md()))
            self.assertEqual(rep["new"], [URL])
            text = open(os.path.join(d, "intune/device-management/x.md"), encoding="utf-8").read()
            self.assertIn("source: " + URL, text)
            self.assertIn("read_on: 2026-12-12", text)
            self.assertIn("learn_updated_at: 2026-12-10T18:45:00Z", text)
            self.assertIn("CC BY 4.0", text)
            self.assertIn("# Test page\n\nSome text.\n", text)
            self.assertNotIn("\r", text)
            self.assertEqual(json.load(open(os.path.join(d, "_state/checked.json"))), {URL: "2026-12-12"})

    def test_second_run_sends_etag_and_304_changes_nothing(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md()))
            before = open(os.path.join(d, "intune/device-management/x.md"), encoding="utf-8").read()
            fake = Fake(B.Response(304, {}, b"", URL))
            rep = run([URL], d, fake)
            self.assertEqual(rep["unchanged"], [URL])
            self.assertEqual(fake.calls[0][1]["If-None-Match"], '"e1"')
            self.assertEqual(fake.calls[0][1]["Accept"], "text/markdown")
            self.assertEqual(before, open(os.path.join(d, "intune/device-management/x.md"), encoding="utf-8").read())

    def test_full_check_sends_no_etag_and_catches_a_silent_edit(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md()))
            fake = Fake(md(PAGE.replace("Some text.", "Silently edited."), etag='"e1"'))  # same ETag, new text
            rep = run([URL], d, fake, full=True)
            self.assertNotIn("If-None-Match", fake.calls[0][1])
            self.assertEqual(rep["changed"], [URL])

    def test_new_etag_same_text_is_not_a_change(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md()))
            rep = run([URL], d, Fake(md(etag='"e2"')))
            self.assertEqual(rep["unchanged"], [URL])
            self.assertEqual(rep["changed"], [])
            self.assertEqual(B.read_header(os.path.join(d, "intune/device-management/x.md"))["etag"], '"e2"')
            self.assertEqual(B.read_header(os.path.join(d, "intune/device-management/x.md"))["read_on"], "2026-12-12")

    def test_changed_text_is_reported_and_read_on_moves(self):
        with tempfile.TemporaryDirectory() as d:
            B.run([URL], d, fetch=Fake(md()), delay=0, sleep=lambda s: None, now=lambda: "2026-12-01")
            rep = run([URL], d, Fake(md(PAGE.replace("Some text.", "Other text."), etag='"e3"')))
            self.assertEqual(rep["changed"], [URL])
            self.assertEqual(B.read_header(os.path.join(d, "intune/device-management/x.md"))["read_on"], "2026-12-12")

    def test_404_is_recorded_and_old_file_is_kept(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md()))
            rep = run([URL], d, Fake(B.Response(404)))
            self.assertEqual(rep["gone"], [URL])
            self.assertTrue(os.path.exists(os.path.join(d, "intune/device-management/x.md")))
            self.assertEqual(json.load(open(os.path.join(d, "_state/gone.json"))), {URL: "2026-12-12"})

    def test_429_stops_the_whole_run(self):
        with tempfile.TemporaryDirectory() as d:
            urls = [URL + str(i) for i in range(5)]
            fake = Fake(B.Response(429))
            rep = run(urls, d, fake)
            self.assertIn("429", rep["stopped"])
            self.assertEqual(len(fake.calls), 1)

    def test_one_503_stops_the_run_and_keeps_retry_after(self):
        with tempfile.TemporaryDirectory() as d:
            urls = [URL + str(i) for i in range(5)]
            fake = Fake(B.Response(503, {"retry-after": "120"}))
            rep = run(urls, d, fake)
            self.assertIn("503", rep["stopped"])
            self.assertIn("Retry-After: 120", rep["stopped"])
            self.assertEqual(len(fake.calls), 1)

    def test_503_between_successes_still_stops(self):
        with tempfile.TemporaryDirectory() as d:
            fake = Fake(md(), B.Response(503), md())
            rep = run([URL, URL + "b", URL + "c"], d, fake)
            self.assertEqual(len(fake.calls), 2)
            self.assertTrue(rep["stopped"])

    def test_gone_entry_is_cleared_when_page_is_back_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md()))
            run([URL], d, Fake(B.Response(404)))
            run([URL], d, Fake(B.Response(304, {}, b"", URL)))
            self.assertEqual(json.load(open(os.path.join(d, "_state/gone.json"))), {})

    def test_delay_cannot_go_below_one_second(self):
        import inspect
        self.assertIn("max(a.delay, 1.0)", inspect.getsource(B.main))

    def test_three_failures_in_a_row_stop_the_run(self):
        with tempfile.TemporaryDirectory() as d:
            urls = [URL + str(i) for i in range(6)]
            fake = Fake(B.Response(500))
            rep = run(urls, d, fake)
            self.assertIn("three failures", rep["stopped"])
            self.assertEqual(len(fake.calls), 3)

    def test_html_answer_is_an_error_not_a_baseline(self):
        with tempfile.TemporaryDirectory() as d:
            rep = run([URL], d, Fake(md(ctype="text/html")))
            self.assertEqual(rep["new"], [])
            self.assertEqual(len(rep["errors"]), 1)
            self.assertFalse(os.path.exists(os.path.join(d, "intune")))

    def test_rejected_url_never_hits_the_network(self):
        with tempfile.TemporaryDirectory() as d:
            fake = Fake(md())
            rep = run(["https://evil.example/x"], d, fake)
            self.assertEqual(fake.calls, [])
            self.assertEqual(len(rep["rejected"]), 1)

    def test_server_values_are_cleaned_in_header(self):
        with tempfile.TemporaryDirectory() as d:
            run([URL], d, Fake(md(etag='"a\nb::error::x"')))
            head = open(os.path.join(d, "intune/device-management/x.md"), encoding="utf-8").read().split("---")[1]
            self.assertEqual(len([l for l in head.split("\n") if l.startswith("etag:")]), 1)

    def test_records_urls_are_collected(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "a.json"), "w") as f:
                json.dump({"sources": [{"url": URL + "#h"}, {"url": "https://x.example/y"}]}, f)
            self.assertEqual(B.urls_from_records(d), [URL])


if __name__ == "__main__":
    unittest.main()
