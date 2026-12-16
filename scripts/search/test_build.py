import os
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build  # noqa: E402
import fixtures  # noqa: E402


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.mkdtemp()
        self.root = fixtures.make_root(self.td)
        self.out = os.path.join(self.td, "i.sqlite")

    def test_layers_and_metadata(self):
        n, stats, problems = build.build(self.root, self.out, "deadbeef")
        self.assertEqual(n, 1)
        self.assertEqual(problems, [])
        self.assertEqual(stats["table"], 1)
        self.assertEqual(stats["row"], 2)
        self.assertEqual(stats["code"], 1)
        self.assertEqual(stats["callout"], 1)
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        page = db.execute("SELECT product, title, learn_updated_at, preview_title, url FROM pages").fetchone()
        self.assertEqual(page[0], "intune")
        self.assertIn("(preview)", page[1])
        self.assertEqual(page[3], 1)
        self.assertTrue(page[2].startswith("2026-12-10"))
        self.assertEqual(db.execute("SELECT value FROM meta WHERE key='baseline_commit'").fetchone()[0], "deadbeef")

    def test_long_list_is_cut_into_short_passages_that_overlap_by_one_line(self):
        items = "\n".join("- Item %d says something about thing number %d in the list of checks." % (i, i)
                          for i in range(1, 41))
        with open(os.path.join(self.root, "intune", "demo", "longlist.md"), "w", encoding="utf-8") as f:
            f.write(fixtures.HEADER.format(slug="longlist") + "# Long list\n\nChecks:\n\n" + items + "\n")
        n, stats, problems = build.build(self.root, self.out, "x")
        self.assertEqual(problems, [])
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        rows = db.execute("SELECT p.start_line, p.end_line, p.n_words FROM passages p JOIN pages g ON g.id = p.page_id "
                          "WHERE g.path LIKE '%longlist.md' AND p.kind = 'prose' ORDER BY p.start_line").fetchall()
        self.assertGreater(len(rows), 3)
        for s, e, w in rows:
            self.assertLessEqual(w, build.MAX_PROSE_WORDS + 20)
        for a, b in zip(rows, rows[1:]):
            self.assertEqual(b[0], a[1])  # one shared line, so no sentence is ever cut off from its neighbour
        self.assertEqual(rows[-1][1], rows[0][0] + 41)  # intro line, 40 list items: every line is in a passage

    def test_row_carries_header_names(self):
        build.build(self.root, self.out, "x")
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        row = db.execute("SELECT text FROM passages WHERE kind='row' AND text LIKE 'Setting: Device limit%'").fetchone()
        self.assertEqual(row[0], "Setting: Device limit; Default: 15; Notes: Per user")

    def test_code_tokens_stay_whole(self):
        build.build(self.root, self.out, "x")
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        for q in ('"Get-MgUser"', '"a_b.c"', '"--flag"'):
            self.assertEqual(len(db.execute("SELECT rowid FROM fts_code WHERE fts_code MATCH ?", (q,)).fetchall()), 1, q)

    def test_callout_is_label_plus_paragraph(self):
        build.build(self.root, self.out, "x")
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        text = db.execute("SELECT text FROM passages WHERE kind='callout'").fetchone()[0]
        self.assertEqual(text, "Important\n\nChanging the limit does not remove devices that are already enrolled.")

    def test_grounding_check_catches_a_changed_passage(self):
        """Mutation test: corrupt one stored passage and the grounding check must fire."""
        build.build(self.root, self.out, "x")
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        db.execute("UPDATE passages SET text = replace(text, '15 devices', '16 devices') "
                   "WHERE kind='prose' AND text LIKE '%15 devices%'")
        db.commit()
        self.assertTrue(build.verify(db, self.root))

    def test_long_table_is_split_and_repeats_header(self):
        rows = "\n".join("| item%d | v%d |" % (i, i) for i in range(95))
        page = fixtures.HEADER.format(slug="big") + "# Big\n\n| Name | Value |\n| --- | --- |\n" + rows + "\n"
        with open(os.path.join(self.root, "intune", "demo", "big.md"), "w", encoding="utf-8") as f:
            f.write(page)
        n, stats, problems = build.build(self.root, self.out, "x")
        self.assertEqual(problems, [])
        self.assertEqual(stats["table"] - 1, 3)  # 95 rows in pieces of 40: 3 pieces
        self.assertEqual(stats["row"] - 2, 95)

    def test_grounding_check_catches_a_changed_repeated_header(self):
        """Review note on PR 584: later table pieces must also have the exact header lines."""
        rows = "\n".join("| item%d | v%d |" % (i, i) for i in range(95))
        page = fixtures.HEADER.format(slug="big") + "# Big\n\n| Name | Value |\n| --- | --- |\n" + rows + "\n"
        with open(os.path.join(self.root, "intune", "demo", "big.md"), "w", encoding="utf-8") as f:
            f.write(page)
        build.build(self.root, self.out, "x")
        db = sqlite3.connect(self.out)
        self.addCleanup(db.close)
        db.execute("UPDATE passages SET text = replace(text, '| Name | Value |', '| Name | Other |') WHERE hdr_lines = 2")
        db.commit()
        self.assertTrue(build.verify(db, self.root))

    def test_rebuild_is_deterministic(self):
        build.build(self.root, self.out, "x")
        a = sqlite3.connect(self.out)
        first = a.execute("SELECT kind, start_line, end_line, text FROM passages ORDER BY id").fetchall()
        a.close()
        build.build(self.root, self.out, "x")
        b = sqlite3.connect(self.out)
        self.addCleanup(b.close)
        self.assertEqual(first, b.execute("SELECT kind, start_line, end_line, text FROM passages ORDER BY id").fetchall())


if __name__ == "__main__":
    unittest.main()
