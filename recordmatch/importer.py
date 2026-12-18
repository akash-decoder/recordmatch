"""Parse a single UTF-8 CSV without altering source values or column order."""

import csv
from dataclasses import dataclass
from io import StringIO
from .matching import FIELDS, normalize

MAX_BYTES = 5_000_000
MAX_ROWS = 5000
MAX_CELL = 4096


@dataclass
class Dataset:
    headers: list[str]
    rows: list[list[str]]
    column_ids: list[int]

    def normalized(self):
        return [tuple(normalize(row[i]) for i in self.column_ids) for row in self.rows]


def parse(raw, mapping=None):
    if len(raw) > MAX_BYTES:
        raise ValueError("The file exceeds 5 MB.")
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("Save your CSV as UTF-8 and try again.") from exc
    if "\x00" in content:
        raise ValueError("Binary data is not supported.")
    reader = csv.reader(StringIO(content, newline=""), strict=True)
    try:
        headers = next(reader, [])
        keys = [normalize(h) for h in headers]
        if (
            not keys
            or len(keys) > 64
            or not all(keys)
            or any(len(h) > 100 for h in headers)
        ):
            raise ValueError("Use 1–64 named columns, up to 100 characters each.")
        if len(keys) != len(set(keys)):
            raise ValueError("Duplicate header. Give each column a unique name.")
        if mapping is None:
            missing = [f for f in FIELDS if f not in keys]
            if missing:
                raise ValueError("Missing fields: " + ", ".join(missing))
            mapping = [keys.index(f) for f in FIELDS]
        if (
            not isinstance(mapping, list)
            or len(mapping) != len(FIELDS)
            or any(type(i) is not int or not 0 <= i < len(keys) for i in mapping)
            or len(set(mapping)) != len(mapping)
        ):
            raise ValueError("Choose six distinct source columns.")
        rows = []
        for row in reader:
            line = reader.line_num
            if len(row) != len(headers):
                raise ValueError(f"Column count differs on line {line}.")
            if any(len(v) > MAX_CELL for v in row):
                raise ValueError(f"Cell exceeds {MAX_CELL} characters on line {line}.")
            if len(rows) >= MAX_ROWS:
                raise ValueError("Split the CSV into files of at most 5,000 rows.")
            rows.append(row)
    except csv.Error as exc:
        raise ValueError(f"Invalid CSV near line {reader.line_num}.") from exc
    if not rows:
        raise ValueError("The file has no data rows.")
    return Dataset(headers, rows, mapping)
