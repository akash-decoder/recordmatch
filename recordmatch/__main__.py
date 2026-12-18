"""Print possible matches. Row IDs are one-based and exclude the header."""

import argparse
from pathlib import Path
from .scoring import analyze
from .importer import parse, MAX_BYTES


def scan(dataset):
    for i, j, score, _ in sorted(analyze(dataset)["pairs"]):
        yield i, j, score


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    try:
        with args.csv.open("rb") as source:
            dataset = parse(source.read(MAX_BYTES + 1))
        print("left_id,right_id,score")
        for left, right, score in scan(dataset):
            print(f"{left},{right},{score:.6f}")
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
