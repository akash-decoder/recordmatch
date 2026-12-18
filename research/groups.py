"""What if we treated every connected set of suggestions as one person?"""

from itertools import combinations
from collections import defaultdict
import json
from research.benchmark import read, train, shortlist, features, metrics


def transitive_pairs(size, edges):
    parent = list(range(size))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in edges:
        parent[find(a)] = find(b)
    groups = defaultdict(list)
    for i in range(size):
        groups[find(i)].append(i)
    return {p for g in groups.values() for p in combinations(g, 2)}


def simulate(number):
    model, _ = train(True)
    rows, truth = read(number)
    pairs = sorted(shortlist(rows, True))
    scores = model.predict_proba([features(rows[i], rows[j], True) for i, j in pairs])[
        :, 1
    ]
    output = {}
    for threshold in (0.5, 0.9):
        edges = {p for p, s in zip(pairs, scores) if s >= threshold}
        linked = transitive_pairs(len(rows), edges)
        output[str(threshold)] = {
            "direct": metrics(edges, truth),
            "after_grouping": metrics(linked, truth),
        }
    return output


if __name__ == "__main__":
    print(json.dumps({n: simulate(n) for n in (2, 3)}, indent=2))
