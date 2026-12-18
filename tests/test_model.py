import unittest
from recordmatch.scoring import probability, analyze
from recordmatch.importer import parse
from recordmatch.matching import shortlist, features
from research.benchmark import train, read
from tests.test_csv import HEADER


class ModelTests(unittest.TestCase):
    def test_parity(self):
        model, _ = train(True)
        rows, _ = read(3)
        pairs = sorted(shortlist(rows, True))
        values = model.predict_proba(
            [features(rows[i], rows[j], True) for i, j in pairs]
        )
        self.assertLess(
            max(
                abs(probability(rows[i], rows[j]) - v[1])
                for (i, j), v in zip(pairs, values)
            ),
            1e-12,
        )

    def test_budget(self):
        with self.assertRaises(ValueError):
            analyze(parse(HEADER + b",,,,,47500\n" * 5000))

    def test_exact(self):
        self.assertTrue(analyze(parse(HEADER + b",,00123,,,\n" * 2))["pairs"][0][3])
