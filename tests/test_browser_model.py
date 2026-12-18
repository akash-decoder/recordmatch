import json
from pathlib import Path
import subprocess
import unittest
from research.benchmark import read
from recordmatch.importer import Dataset
from recordmatch.scoring import analyze, probability


def node(code, arg):
    src = Path("web/weights.js").read_text() + Path("web/engine.js").read_text()
    src += "\nconst input=JSON.parse(require('fs').readFileSync(0,'utf8'));\n" + code
    return json.loads(
        subprocess.run(
            ["node", "-e", src],
            input=json.dumps(arg),
            text=True,
            capture_output=True,
            check=True,
        ).stdout
    )


class BrowserScorer(unittest.TestCase):
    def test_full_benchmark(self):
        rows, _ = read(3)
        data = Dataset(["a", "b", "c", "d", "e", "f"], rows, list(range(6)))
        js = node("console.log(JSON.stringify(Engine.analyze(input)))", vars(data))
        self.assertEqual(analyze(data), js)

    def test_csv_and_limits(self):
        js = node(
            """console.log(JSON.stringify(input.map(text=>{
           try{return Engine.parse(text).rows}catch(e){return null}
        })))""",
            [
                'a,b\r\n"q""7","ab\ncd"\r\n',
                "a,b\n1",
                "a,a\n1,2",
                'a\n"x',
                'a\n"x"z',
                "a\n\0",
            ],
        )
        self.assertEqual(js, [[['q"7', "ab\ncd"]], None, None, None, None, None])

    def test_unicode(self):
        from recordmatch.matching import normalize

        rows = [
            ["Straße", "ß", "９", "Ä", "ΣΣ", "0097"],
            ["STRASSE", "ss", "9", "ä", "σσ", "0097"],
        ]
        expected = probability(*[tuple(map(normalize, r)) for r in rows])
        actual = node("console.log(Engine.explain(...input).score)", rows)
        self.assertAlmostEqual(expected, actual, places=12)


class BenchmarkCharts(unittest.TestCase):
    def setUp(self):
        self.charts = json.loads(
            Path("web/benchmarks.js")
            .read_text()
            .strip()
            .removeprefix("const BENCHMARKS = ")
            .removesuffix(";")
        )

    def test_published_model_results(self):
        snapshots = json.loads(Path("research/results.json").read_text())
        for n in [2, 3]:
            data = self.charts[f"FEBRL {n}"]
            results = snapshots[f"revised_febrl{n}"]
            self.assertEqual(data["candidates"], results["candidates"])
            self.assertEqual(data["blocked"], results["missed_before_scoring"])
            self.assertEqual(data["rules"], results["three_agreements"])
            for cutoff in ["0.5", "0.9", "0.99"]:
                self.assertEqual(
                    data["models"]["Logistic regression"][cutoff],
                    results["model_" + cutoff],
                )

    def test_tradeoffs(self):
        for report in self.charts.values():
            for series in report["models"].values():
                previous = report["candidates"]
                for cutoff in sorted(series, key=float):
                    result = series[cutoff]
                    self.assertEqual(
                        result["correct"] + result["missed"], report["true_pairs"]
                    )
                    self.assertEqual(
                        result["correct"] + result["false_alerts"], result["flagged"]
                    )
                    self.assertLessEqual(result["flagged"], previous)
                    self.assertGreaterEqual(result["missed"], report["blocked"])
                    previous = result["flagged"]
