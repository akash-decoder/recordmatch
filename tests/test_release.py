import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from fastapi.testclient import TestClient
from recordmatch.api import create_app
from recordmatch.importer import parse, Dataset
from recordmatch.scoring import analyze
from research.benchmark import read
from tests.test_csv import SAMPLE, HEADER


class ReleaseTests(unittest.TestCase):
    def test_host_and_origin(self):
        with TemporaryDirectory() as home:
            app = create_app(Path(home) / "test.sqlite")
            with TestClient(app, base_url="http://localhost") as c:
                c.headers["x-recordmatch"] = "1"
                self.assertEqual(
                    c.get(
                        "/api/runs", headers={"Origin": "https://example.org"}
                    ).status_code,
                    403,
                )
                self.assertEqual(
                    c.get("/api/runs", headers={"Host": "example.org"}).status_code, 400
                )
                self.assertEqual(
                    c.post("/api/imports", content=b"x" * 5000001).status_code, 413
                )
                self.assertEqual(
                    c.post("/api/runs/bad/decisions", content=b"{").status_code, 422
                )

    def test_permuted_columns(self):
        data = parse(SAMPLE, [1, 0, 2, 3, 4, 5])
        self.assertEqual(data.normalized()[0][0], "tan")
        with self.assertRaises(ValueError):
            parse(SAMPLE, [0] * 6)

    def test_empty_and_large_fields(self):
        self.assertFalse(analyze(parse(HEADER + b",,,,,\n,,,,,\n"))["pairs"])
        with self.assertRaises(ValueError):
            analyze(parse(HEADER + b"x" * 257 + b",,,,,\n"))

    def test_packaged_predictions(self):
        rows, truth = read(3)
        report = analyze(Dataset([], rows, list(range(6))))
        predicted = {(i - 1, j - 1) for i, j, *_ in report["pairs"]}
        self.assertEqual(
            (
                report["compared"],
                len(truth & predicted),
                len(predicted - truth),
                len(truth - predicted),
            ),
            (56196, 6121, 47, 417),
        )
