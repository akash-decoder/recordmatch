import unittest
from pathlib import Path
from recordmatch.importer import parse
from recordmatch.__main__ import scan

SAMPLE = Path("examples/household.csv").read_bytes()
HEADER = SAMPLE.splitlines()[0] + b"\n"


class CsvTests(unittest.TestCase):
    def test_example(self):
        pairs = list(scan(parse(SAMPLE)))
        self.assertEqual(len(pairs), 3)
        self.assertEqual([round(p[2], 4) for p in pairs], [0.9995, 0.9998, 0.9970])

    def test_no_pairs(self):
        self.assertEqual(list(scan(parse(HEADER + b",,,,,\n,,,,,\n"))), [])

    def test_invalid(self):
        for bad in [
            b"",
            HEADER,
            b"name,name\n1,2",
            b"a,b\n1,2",
            HEADER + b"bad",
            HEADER + b'"bad',
            HEADER + b"\xff",
            HEADER + b"a" * 4097 + b",,,,,",
            HEADER + b",,,,,\n" * 5001,
        ]:
            with self.subTest(size=len(bad)), self.assertRaises(ValueError):
                parse(bad)

    def test_original(self):
        raw = b"\xef\xbb\xbf" + HEADER + b'"A,B",Tan,12,road,town,00170'
        self.assertEqual(
            parse(raw).rows[0], ["A,B", "Tan", "12", "road", "town", "00170"]
        )
