"""Shared blocking rules and feature ordering for training and inference."""

from collections import defaultdict
from itertools import combinations
import unicodedata

FIELDS = ("given_name", "surname", "street_number", "address_1", "suburb", "postcode")
BLOCKS = [(1,), (5,), (3,), (0, 4)]


def normalize(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def candidates(rows, rules, limit=None):
    result = set()
    for fields in rules:
        groups = defaultdict(list)
        for index, row in enumerate(rows):
            key = tuple(row[f] for f in fields)
            if all(key):
                groups[key].append(index)
        for group in groups.values():
            count = len(group) * (len(group) - 1) // 2
            if limit and count > limit:
                raise ValueError(
                    "Too many similar rows. Split this dataset into smaller files."
                )
            for pair in combinations(group, 2):
                result.add(pair)
                if limit and len(result) > limit:
                    raise ValueError("Too many comparison pairs. Split this file.")
    return result


def bigrams(value):
    text = "^" + value + "$"
    return {text[i : i + 2] for i in range(len(text) - 1)}


def shortlist(rows, revised, limit=None):
    pairs = candidates(rows, BLOCKS, limit)
    if revised:
        pairs.update(candidates(rows, [(0, 2), (2, 4)], limit))
        # Ignore whitespace errors within street names and changes in name order.
        folded = [(r[3].replace(" ", ""), *sorted(r[:2])) for r in rows]
        pairs.update(candidates(folded, [(0,), (1, 2)], limit))
    if limit and len(pairs) > limit:
        raise ValueError("Too many comparison pairs. Split this file.")
    return pairs


def features(left, right, revised):
    values = []
    for i, (a, b) in enumerate(zip(left, right)):
        present = bool(a and b)
        values.extend([int(present and a == b), int(not present)])
        if i in (0, 1, 3, 4):
            x, y = bigrams(a), bigrams(b)
            values.append(2 * len(x & y) / (len(x) + len(y)) if present else 0)
    if revised:
        swapped = all(left[:2]) and left[:2] == right[:2][::-1]
        street = left[3] and left[3].replace(" ", "") == right[3].replace(" ", "")
        values.extend([int(swapped), int(bool(street))])
    return values


FEATURE_NAMES = []
for field in FIELDS:
    FEATURE_NAMES.extend([field + "_same", field + "_missing"])
    if field not in ("street_number", "postcode"):
        FEATURE_NAMES.append(field + "_dice")
FEATURE_NAMES.extend(["swapped", "street_compact"])
