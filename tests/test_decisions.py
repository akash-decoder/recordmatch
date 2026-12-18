import csv
import io
import unittest
import zipfile
from recordmatch.decisions import restore
from recordmatch.export import snapshot, safe_cell
from recordmatch.importer import parse
from recordmatch.scoring import analyze
from tests.test_csv import SAMPLE

DATA = parse(SAMPLE)
RESULT = analyze(DATA)
MERGE = dict(a=1, b=2, action="merge", keep=1, choices=[1] * 6, confirm=[1, 2])
APART = dict(a=1, b=3, action="separate")
CHAIN = dict(MERGE, a=2, b=3, confirm=[1, 2, 3])
UNDO = dict(action="undo")


def exported(events, name):
    archive = zipfile.ZipFile(io.BytesIO(snapshot(DATA, RESULT, events)))
    return list(csv.reader(io.StringIO(archive.read(name).decode("utf-8-sig"))))


class Decisions(unittest.TestCase):
    def test_household(self):
        history = [APART, MERGE]
        self.assertEqual(
            exported(history, "cleaned.csv")[1:], [DATA.rows[0], DATA.rows[2]]
        )
        self.assertEqual(len(exported(history, "pending.csv")), 1)
        self.assertEqual(
            [r[-1] for r in exported(history, "mapping.csv")[1:]], ["1", "1", "2"]
        )
        self.assertEqual(exported(history + [UNDO], "cleaned.csv")[1:], DATA.rows)
        self.assertEqual(DATA.rows, parse(SAMPLE).rows)

    def test_no_transitive_merge(self):
        with self.assertRaises(ValueError):
            restore(DATA, RESULT["pairs"], [APART, MERGE, CHAIN])
        with self.assertRaises(ValueError):
            restore(DATA, RESULT["pairs"], [MERGE, dict(CHAIN, confirm=[2, 3])])
        self.assertEqual(len(restore(DATA, RESULT["pairs"], [MERGE, CHAIN]).values), 1)

    def test_defer_and_fields(self):
        events = [dict(MERGE, action="defer")]
        self.assertIn("defer", [r[3] for r in exported(events, "pending.csv")])
        event = dict(MERGE, keep=2, choices=[1, 1, 2, 2, 2, 2])
        self.assertEqual(exported(events + [event], "cleaned.csv")[1][0], "Mina")

    def test_spreadsheet(self):
        for text in ["=1", "  +1", "\t=1", "＠name", "-x", "\nvalue"]:
            self.assertTrue(safe_cell(text).startswith("'"))
        self.assertEqual(safe_cell("0012"), "0012")
