"""Export a snapshot without changing source data."""

import csv
import json
import unicodedata
from io import BytesIO, StringIO
from zipfile import ZipFile, ZIP_DEFLATED
from .decisions import restore


def safe_cell(value):
    value = str(value)
    tested = unicodedata.normalize("NFKC", value)
    if tested.startswith(("\r", "\n", "\t")) or tested.lstrip().startswith(
        ("=", "+", "-", "@")
    ):
        return "'" + value
    return value


def csv_bytes(rows):
    dest = StringIO(newline="")
    writer = csv.writer(dest, quoting=csv.QUOTE_ALL)
    writer.writerows([safe_cell(v) for v in row] for row in rows)
    return dest.getvalue().encode("utf-8-sig")


def snapshot(dataset, result, events):
    state = restore(dataset, result["pairs"], events)
    pending = [
        [a, b, s, state.status(a, b), state.target[a], state.target[b]]
        for a, b, s, _ in result["pairs"]
        if state.status(a, b) in ("defer", "pending")
    ]
    ids = sorted(state.values)
    output_ids = {idx: k for k, idx in enumerate(ids, 1)}
    mapping = [[i, idx, output_ids[idx]] for i, idx in state.target.items()]
    stream = BytesIO()
    with ZipFile(stream, "w", ZIP_DEFLATED) as bundle:
        bundle.writestr(
            "cleaned.csv", csv_bytes([dataset.headers] + [state.values[i] for i in ids])
        )
        bundle.writestr(
            "pending.csv",
            csv_bytes(
                [
                    [
                        "left",
                        "right",
                        "score",
                        "status",
                        "left_survivor",
                        "right_survivor",
                    ]
                ]
                + pending
            ),
        )
        bundle.writestr(
            "mapping.csv",
            csv_bytes([["source_id", "survivor_id", "output_row"]] + mapping),
        )
        bundle.writestr(
            "audit.json",
            json.dumps(
                {
                    "model": result["model"],
                    "source_count": len(dataset.rows),
                    "output_count": len(ids),
                    "column_ids": dataset.column_ids,
                    "events": events,
                },
                indent=2,
            ),
        )
    return stream.getvalue()
