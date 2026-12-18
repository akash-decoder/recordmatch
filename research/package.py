"""Fit the revised estimator and save numeric parameters only."""

import json
from pathlib import Path
from research.benchmark import train, BLOBS
from recordmatch.matching import FEATURE_NAMES, FIELDS


def export():
    model, summary = train(True)
    package = dict(
        version="febrl1-lr-1",
        preprocessing=1,
        classes=model.classes_.tolist(),
        fields=FIELDS,
        features=FEATURE_NAMES,
        weights=model.coef_[0].tolist(),
        intercept=float(model.intercept_[0]),
        training=summary,
        dataset_blob=BLOBS[1],
    )
    dest = Path(__file__).resolve().parents[1] / "recordmatch" / "model.json"
    dest.write_text(json.dumps(package, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    export()
