"""Reproduce the Record Match experiments. Run with Python 3.12 and scikit-learn."""

import csv
import hashlib
import json
import re
from collections import defaultdict
from itertools import combinations
from pathlib import Path
from urllib.request import urlopen

from sklearn.linear_model import LogisticRegression
from recordmatch.matching import FIELDS, normalize, features, candidates, shortlist

ROOT = Path(__file__).resolve().parent
BASE = "https://raw.githubusercontent.com/J535D165/recordlinkage/master/recordlinkage/datasets/febrl/"
BLOBS = {
    1: "541783ea625cbe897213da89663ac9786ef19403",
    2: "3c84e45551c0626929e80d046eaacf91a2a70634",
    3: "0cc17728341c123cf43e7faabda49bfee6b3e91e",
}


def read(number):
    path = ROOT / "data" / f"dataset{number}.csv"
    path.parent.mkdir(exist_ok=True)
    if path.exists():
        raw = path.read_bytes()
    else:
        with urlopen(BASE + path.name, timeout=40) as response:
            raw = response.read()
    blob = f"blob {len(raw)}\0".encode() + raw
    if hashlib.sha1(blob).hexdigest() != BLOBS[number]:
        raise ValueError(
            f"Unexpected dataset version for {path.name}. Check data source."
        )
    if not path.exists():
        path.write_bytes(raw)
    people = defaultdict(list)
    rows = []
    with path.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file, skipinitialspace=True):
            # Only the evaluator sees the entity key. It is never a model feature.
            identity = re.fullmatch(r"rec-(\d+)-(?:org|dup-\d+)", row["rec_id"])[1]
            people[identity].append(len(rows))
            rows.append(tuple(normalize(row[name]) for name in FIELDS))
    truth = {pair for group in people.values() for pair in combinations(group, 2)}
    return rows, truth


def metrics(predicted, truth):
    tp = len(predicted & truth)
    return dict(
        flagged=len(predicted),
        correct=tp,
        false_alerts=len(predicted) - tp,
        missed=len(truth) - tp,
        precision=round(tp / len(predicted), 6) if predicted else None,
        recall=round(tp / len(truth), 6),
        f1=round(2 * tp / (len(predicted) + len(truth)), 6),
    )


def train(revised):
    rows, truth = read(1)
    pairs = sorted(shortlist(rows, revised))
    model = LogisticRegression(max_iter=1000, random_state=42)
    model.fit(
        [features(rows[i], rows[j], revised) for i, j in pairs],
        [int(pair in truth) for pair in pairs],
    )
    return model, dict(
        rows=len(rows), candidates=len(pairs), positives=len(set(pairs) & truth)
    )


def evaluate(number, revised):
    model, training = train(revised)
    rows, truth = read(number)
    pairs = sorted(shortlist(rows, revised))
    scores = model.predict_proba(
        [features(rows[i], rows[j], revised) for i, j in pairs]
    )[:, 1]
    total = len(rows) * (len(rows) - 1) // 2
    result = dict(
        training=training,
        evaluation_rows=len(rows),
        all_pairs=total,
        true_pairs=len(truth),
        candidates=len(pairs),
        missed_before_scoring=len(truth - set(pairs)),
        comparison_reduction=round(1 - len(pairs) / total, 8),
    )
    result["surname_only_block"] = metrics(candidates(rows, [(1,)]), truth)
    result["exact_full_name_postcode"] = metrics(candidates(rows, [(0, 1, 5)]), truth)
    # Handwritten baseline. Any 3 agreements among 6 populated fields.
    rules = {
        p
        for p in pairs
        if sum(bool(a and a == b) for a, b in zip(rows[p[0]], rows[p[1]])) >= 3
    }
    result["three_agreements"] = metrics(rules, truth)
    for threshold in (0.5, 0.9, 0.99):
        flagged = {p for p, s in zip(pairs, scores) if s >= threshold}
        result[f"model_{threshold}"] = metrics(flagged, truth)
    return result


def run():
    return {
        "original_febrl2": evaluate(2, False),
        "revised_febrl2": evaluate(2, True),
        "original_febrl3": evaluate(3, False),
        "revised_febrl3": evaluate(3, True),
    }


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
