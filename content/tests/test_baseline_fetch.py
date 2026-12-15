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
    """Markdown answers come from the queue. The HTML form of the page (second request per page) comes
    from `html` and is counted separately, so tests about the markdown requests stay simple."""

    def __init__(self, *responses, html=None):
        self.responses, self.calls, self.html_calls = list(responses), [], []
        self.html = html if html is not None else html_page("<p>Some text.</p>")

    def __call__(self, url, headers):
        if headers.get("Accept") == "text/html":
            self.html_calls.append(url)
            return self.html
        self.calls.append((url, dict(headers)))
        return self.responses.pop(0) if len(self.responses) > 1 else self.responses[0]


def html_page(content, status=200, ctype="text/html; charset=utf-8"):
    body = '<html><body><main><h1>T</h1><div class="content">%s</div></main></body></html>' % content
    return B.Response(status, {"content-type": ctype}, body.encode("utf-8"), URL)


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

    def test_lost_spaces_are_restored_from_the_html_form(self):
        page = PAGE.replace("Some text.", "On the page, expand **Monitor**and then select.")
        fake = Fake(md(page), html=html_page("<p>On the page, expand <strong>Monitor</strong> and then select.</p>"))
        with tempfile.TemporaryDirectory() as d:
            rep = run([URL], d, fake)
            text = open(os.path.join(d, "intune/device-management/x.md"), encoding="utf-8").read()
            self.assertIn("expand **Monitor** and then select.", text)
            self.assertEqual(rep["spaces_restored"], 1)
            self.assertEqual(len(fake.html_calls), 1)
            # the stored hash is of the repaired text
            body = text.split("---\n", 2)[2].lstrip("\n")
            import hashlib
            self.assertIn("sha256: " + hashlib.sha256(body.encode("utf-8")).hexdigest(), text)

    def test_page_without_usable_html_is_not_written(self):
        for bad in (html_page("", status=500), html_page("<p>x</p>", ctype="text/markdown")):
            with tempfile.TemporaryDirectory() as d:
                rep = run([URL], d, Fake(md(), html=bad))
                self.assertEqual(rep["new"], [])
                self.assertEqual(len(rep["errors"]), 1)
                self.assertFalse(os.path.exists(os.path.join(d, "intune")))

    def test_html_without_the_article_is_not_written(self):
        # a 200 text/html answer that is not the article: layout change, consent page, error page
        other = B.Response(200, {"content-type": "text/html"}, b"<html><body><main><p>Please accept cookies</p></main></body></html>", URL)
        with tempfile.TemporaryDirectory() as d:
            rep = run([URL], d, Fake(md(), html=other))
            self.assertEqual(rep["new"], [])
            self.assertEqual(len(rep["errors"]), 1)
            self.assertIn("no article text", rep["errors"][0])
            self.assertFalse(os.path.exists(os.path.join(d, "intune")))

    def test_html_parser_crash_is_not_written(self):
        original = B._Joins.feed

        def boom(self, data):
            raise RuntimeError("boom")
        B._Joins.feed = boom
        try:
            with tempfile.TemporaryDirectory() as d:
                rep = run([URL], d, Fake(md()))
                self.assertEqual(rep["new"], [])
                self.assertIn("html parse", rep["errors"][0])
                self.assertFalse(os.path.exists(os.path.join(d, "intune")))
        finally:
            B._Joins.feed = original

    def test_three_unusable_html_forms_in_a_row_stop_the_run(self):
        with tempfile.TemporaryDirectory() as d:
            urls = [URL + str(i) for i in range(5)]
            rep = run(urls, d, Fake(md(), html=html_page("", status=500)))
            self.assertEqual(len(rep["errors"]), 3)
            self.assertIn("three failures", rep["stopped"])

    def test_throttling_on_the_html_request_stops_the_run(self):
        with tempfile.TemporaryDirectory() as d:
            rep = run([URL, URL + "2"], d, Fake(md(), html=B.Response(429)))
            self.assertIn("429", rep["stopped"])
            self.assertEqual(rep["new"], [])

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


def fix(md_text, content_html):
    page = '<main><div class="content">%s</div></main>' % content_html
    return B.restore_spaces(md_text, page)


class RestoreSpaces(unittest.TestCase):
    """The glue cases seen on real Learn pages on 2026-12-14."""

    def test_space_after_closing_bold(self):
        out, st = fix("expand **Monitor**and then", "<p>expand <strong>Monitor</strong> and then</p>")
        self.assertEqual(out, "expand **Monitor** and then")
        self.assertEqual(st["fixed"], 1)

    def test_space_after_closing_link(self):
        out, _ = fix("a [Custom role](../x#y)with the", '<p>a <a href="../x#y">Custom role</a> with the</p>')
        self.assertEqual(out, "a [Custom role](../x#y) with the")

    def test_space_before_opening_bold_goes_before_the_marker(self):
        out, _ = fix("select the**Overview** page", "<p>select the <strong>Overview</strong> page</p>")
        self.assertEqual(out, "select the **Overview** page")

    def test_space_before_opening_link(self):
        out, _ = fix("see[Defining variables](v)now", '<p>see <a href="v">Defining variables</a> now</p>')
        self.assertEqual(out, "see [Defining variables](v) now")

    def test_br_in_table_cell(self):
        out, _ = fix("| customization of deploymentand OOBE | x |", "<table><tr><td>customization of deployment<br>and OOBE</td></tr></table>")
        self.assertEqual(out, "| customization of deployment and OOBE | x |")

    def test_br_before_a_bracket_keeps_the_bracket_attached(self):
        out, _ = fix("Interface([DFCI](../d)) Management", '<td>Interface<br>(<a href="../d">DFCI</a>) Management</td>')
        self.assertEqual(out, "Interface ([DFCI](../d)) Management")

    def test_close_then_open_splits_between_the_markers(self):
        out, _ = fix("*not set***Recommended**: 60", "<p><em>not set</em> <br><br><strong>Recommended</strong>: 60</p>")
        self.assertEqual(out, "*not set* **Recommended**: 60")

    def test_entities_in_markdown_still_match(self):
        out, _ = fix("**Devices**&gt;**Monitor**and", "<p><strong>Devices</strong> &gt; <strong>Monitor</strong> and</p>")
        self.assertIn("**Monitor** and", out)

    def test_backslash_escaped_underscore_in_markdown_still_matches(self):
        out, _ = fix("select **LOG\\_ERR**and the", "<p>select <strong>LOG_ERR</strong> and the</p>")
        self.assertEqual(out, "select **LOG\\_ERR** and the")

    def test_dropped_link_markup_with_bold_left_over(self):
        # Learn's markdown kept the bold markers but dropped the link brackets and the space
        out, _ = fix("select **Block**action to stop", '<p>select <strong>Block</strong><a href="x"> action</a> to stop</p>')
        self.assertEqual(out, "select **Block** action to stop")

    def test_dropped_link_markup_after_bold_and_link(self):
        out, _ = fix("see **(CCF)**Best practice", '<p>see <a href="x"><strong>(CCF)</strong></a> Best practice</p>')
        self.assertEqual(out, "see **(CCF)** Best practice")

    def test_words_already_apart_without_markup_count_as_fine_not_unmatched(self):
        out, st = fix("please see the guide now", '<p>please see <a href="g">the guide</a> now</p>')
        self.assertEqual(out, "please see the guide now")
        self.assertEqual(st["unmatched"], 0)

    def test_nothing_changes_when_the_space_is_already_there(self):
        text = "expand **Monitor** and then, select **Reports** page"
        out, st = fix(text, "<p>expand <strong>Monitor</strong> and then, select <strong>Reports</strong> page</p>")
        self.assertEqual(out, text)
        self.assertEqual(st["fixed"], 0)

    def test_no_space_is_added_where_html_has_none(self):
        text = "the **bold**, then x**y**z"
        out, _ = fix(text, "<p>the <strong>bold</strong>, then x<strong>y</strong>z</p>")
        self.assertEqual(out, text)

    def test_only_spaces_are_ever_added(self):
        text = "a **Monitor**and then [link](u)b <br> end"
        out, _ = fix(text, '<p>a <strong>Monitor</strong> and then <a href="u">link</a> b</p>')
        self.assertEqual(out.replace(" ", ""), text.replace(" ", ""))

    def test_unmatched_site_is_left_alone_and_counted(self):
        text = "something else entirely**x**y"
        out, st = fix(text, "<p>gone fishing <strong>here</strong> again</p>")
        self.assertEqual(out, text)
        self.assertEqual(st["unmatched"], 2)  # one site before and one after the bold word

    def test_text_outside_the_article_and_code_blocks_is_ignored(self):
        html = '<nav><p>top <strong>Menu</strong> item</p></nav><main><div class="content"><pre>a <b>x</b> y</pre></div></main>'
        out, st = B.restore_spaces("top **Menu**item a**x**y", html)
        self.assertEqual(out, "top **Menu**item a**x**y")
        self.assertEqual(st["sites"], 0)

    def test_glued_text_inside_a_fenced_block_is_never_touched(self):
        text = "```\nexpand **Monitor**and then\n```\n\nexpand **Monitor**and then"
        out, st = fix(text, "<p>expand <strong>Monitor</strong> and then</p>")
        self.assertEqual(out, "```\nexpand **Monitor**and then\n```\n\nexpand **Monitor** and then")
        self.assertEqual(st["fixed"], 1)

    def test_error_stat_when_the_article_is_missing(self):
        out, st = B.restore_spaces("abc", "<html><main><p>x</p></main></html>")
        self.assertEqual(out, "abc")
        self.assertTrue(st["error"])

    def test_broken_html_does_not_crash(self):
        out, _ = fix("abc", "<p><strong>unclosed <a href=")
        self.assertEqual(out, "abc")


if __name__ == "__main__":
    unittest.main()
