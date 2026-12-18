import json
import unittest
from research.benchmark import ROOT, features, normalize, shortlist, metrics, read, run
from research.groups import transitive_pairs, simulate


class MatchingTests(unittest.TestCase):
    def test_normalization(self):
        self.assertEqual(normalize("  SÃO    Paulo  "), "são paulo")
        self.assertEqual(normalize("0017"), "0017")

    def test_blank_keys_do_not_block_together(self):
        self.assertFalse(shortlist([("",) * 6] * 2, True))

    def test_swapped_names(self):
        a = ("mina", "tan", "", "", "", "")
        b = ("tan", "mina", "", "", "", "")
        self.assertEqual(shortlist([a, b], True), {(0, 1)})
        self.assertEqual(features(a, b, True), features(b, a, True))

    def test_broken_street_spacing(self):
        a = ("", "", "", "hill road", "", "")
        b = ("", "", "", "hill r oad", "", "")
        self.assertEqual(features(a, b, True)[-1], 1)
        self.assertEqual(shortlist([a, b], True), {(0, 1)})

    def test_missed_pairs_count_toward_recall(self):
        self.assertEqual(metrics({(1, 2)}, {(1, 2), (2, 3)})["recall"], 0.5)

    def test_chain_can_add_an_unscored_pair(self):
        edges = {(0, 1), (1, 2)}
        self.assertEqual(transitive_pairs(4, edges) - edges, {(0, 2)})

    def test_input_labels(self):
        for n, size, links in [(1, 1000, 500), (2, 5000, 1934), (3, 5000, 6538)]:
            rows, truth = read(n)
            self.assertEqual((len(rows), len(truth)), (size, links))

    def test_saved_experiments(self):
        expected = json.loads((ROOT / "results.json").read_text())
        self.assertEqual(run(), expected)
        groups = json.loads((ROOT / "group_results.json").read_text())
        for n in (2, 3):
            self.assertEqual(simulate(n), groups[str(n)])


if __name__ == "__main__":
    unittest.main()
