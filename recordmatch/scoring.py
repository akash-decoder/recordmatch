"""Runtime inference. Only the Python standard library is required."""

import json
from math import exp
from pathlib import Path
from .matching import FIELDS, FEATURE_NAMES, shortlist, features

MODEL = json.loads(Path(__file__).with_name("model.json").read_text())
if (
    MODEL["features"] != FEATURE_NAMES
    or MODEL["fields"] != list(FIELDS)
    or MODEL["classes"] != [0, 1]
    or MODEL["preprocessing"] != 1
):
    raise RuntimeError("Model and feature schema differ.")


def probability(left, right):
    vector = features(left, right, True)
    logit = MODEL["intercept"] + sum(
        a * b for a, b in zip(vector, MODEL["weights"], strict=True)
    )
    return 1 / (1 + exp(-logit))


def analyze(dataset, limit=250000):
    rows = dataset.normalized()
    if any(len(v) > 256 for row in rows for v in row):
        raise ValueError("Use up to 256 characters per matching field.")
    pairs = shortlist(rows, True, limit)
    # Rows with only a street number or first name can miss every blocking key.
    # Include literal duplicates even when too little evidence exists for ML.
    seen = {}
    for j, raw in enumerate(dataset.rows):
        if not any(rows[j]):
            continue
        group = seen.setdefault(tuple(raw), [])
        for i in group:
            pairs.add((i, j))
            if len(pairs) > limit:
                raise ValueError("Too many exact pairs. Split this file.")
        group.append(j)
    matches = []
    for i, j in sorted(pairs):
        left, right = rows[i], rows[j]
        exact = dataset.rows[i] == dataset.rows[j] and any(left)
        score = probability(left, right)
        if score >= 0.5 or exact:
            matches.append([i + 1, j + 1, round(score, 8), exact])
    return dict(
        compared=len(pairs),
        pairs=sorted(matches, key=lambda x: (-x[3], -x[2])),
        model=MODEL["version"],
    )
