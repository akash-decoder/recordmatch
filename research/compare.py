"""Compare fixed classifiers and capture threshold tradeoffs without publishing rows."""

import hashlib
import json
from pathlib import Path
import re
import tarfile
import tempfile
from urllib.request import urlopen

from sklearn.ensemble import RandomForestClassifier

from research.benchmark import read, train, features, metrics, normalize, shortlist

ROOT = Path(__file__).resolve().parent
ARCHIVE = "restaurant_0.1.0.tar.gz"
DIGEST = "528cb5537eec6c42aca62986d756b405ede8c56b2876a1b2e581d2d90bb729b7"


def restaurants():
    import pyreadr

    path = ROOT / "data" / ARCHIVE
    if not path.exists():
        with urlopen(
            "https://cran.r-project.org/src/contrib/" + ARCHIVE, timeout=30
        ) as f:
            path.write_bytes(f.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError(
            "Unexpected restaurant benchmark. Check the published archive."
        )

    def frame(archive, name):
        source = archive.extractfile("restaurant/data/" + name + ".RData")
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "table.RData"
            target.write_bytes(source.read())
            return next(iter(pyreadr.read_r(str(target)).values()))

    with tarfile.open(path) as archive:
        table = frame(archive, "restaurant")
        links = frame(archive, "restaurant_gold")
    rows = []
    ids = {}
    for identifier, name, address, city in table[
        ["id", "name", "addr", "city"]
    ].itertuples(index=False, name=None):
        ids[int(identifier)] = len(rows)
        m = re.match(r"^(\d+)\s+(.+)$", normalize(address))
        number, street = m.groups() if m else ("", normalize(address))
        # Explicit out-of-domain stress test. No pseudo-surname or invented postcode.
        rows.append((normalize(name), "", number, street, normalize(city), ""))
    truth = {
        tuple(sorted((ids[int(a)], ids[int(b)])))
        for a, b in zip(links.id_1, links.id_2)
    }
    assert len(rows) == 864 and len(truth) == 112
    return rows, truth


def classifiers():
    lr, _ = train(True)
    rows, truth = read(1)
    pairs = sorted(shortlist(rows, True))
    forest = RandomForestClassifier(
        n_estimators=100, min_samples_leaf=3, random_state=42, n_jobs=1
    )
    forest.fit(
        [features(rows[i], rows[j], True) for i, j in pairs],
        [int(p in truth) for p in pairs],
    )
    return {"Logistic regression": lr, "Random forest": forest}


def evaluate(rows, truth, models):
    pairs = sorted(shortlist(rows, True))
    vectors = [features(rows[i], rows[j], True) for i, j in pairs]
    rules = {
        p
        for p in pairs
        if sum(bool(a and a == b) for a, b in zip(rows[p[0]], rows[p[1]])) >= 3
    }
    report = dict(
        records=len(rows),
        true_pairs=len(truth),
        candidates=len(pairs),
        blocked=len(truth - set(pairs)),
        rules=metrics(rules, truth),
        models={},
    )
    for name, model in models.items():
        scores = model.predict_proba(vectors)[:, 1]
        series = {}
        for threshold in (0.25, 0.5, 0.75, 0.9, 0.95, 0.99):
            series[str(threshold)] = metrics(
                {pair for pair, score in zip(pairs, scores) if score >= threshold},
                truth,
            )
        report["models"][name] = series
    return report


def main():
    models = classifiers()
    report = {f"FEBRL {n}": evaluate(*read(n), models) for n in (2, 3)}
    report["Restaurants"] = evaluate(*restaurants(), models)
    for name, item in report.items():
        print(name, item["candidates"], item["blocked"], item["rules"])
        for alg, series in item["models"].items():
            print(alg, series["0.5"])
    (ROOT.parent / "web" / "benchmarks.js").write_text(
        "const BENCHMARKS = " + json.dumps(report, indent=2) + ";\n"
    )


if __name__ == "__main__":
    main()
