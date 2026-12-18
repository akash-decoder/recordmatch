"""Rebuild the current state from explicit, reversible review actions."""

from dataclasses import dataclass
from .importer import Dataset


@dataclass
class State:
    target: dict
    values: dict
    members: dict
    apart: dict
    decisions: dict
    history: list

    def status(self, a, b):
        x, y = self.target[a], self.target[b]
        if x == y:
            return "merge"
        if y in self.apart[x]:
            return "separate"
        return self.decisions.get((a, b), "pending")

    def apply(self, event, valid):
        if not isinstance(event, dict):
            raise ValueError("Expected a review action.")
        a, b, action = (event.get(k) for k in ("a", "b", "action"))
        if type(a) is not int or type(b) is not int or (a, b) not in valid:
            raise ValueError("Unknown suggestion.")
        if self.status(a, b) not in ("pending", "defer"):
            raise ValueError("Already resolved. Undo your last action first.")
        x, y = self.target[a], self.target[b]
        if action == "merge":
            keep, choices = event.get("keep"), event.get("choices")
            if type(keep) is not int or keep not in (x, y):
                raise ValueError("Select a surviving row.")
            if (
                not isinstance(choices, list)
                or len(choices) != len(self.values[x])
                or any(type(c) is not int or c not in (x, y) for c in choices)
            ):
                raise ValueError("Select the source for each column.")
            combined = self.members[x] | self.members[y]
            if sorted(combined) != event.get("confirm"):
                raise ValueError("Preview and confirm every row in the proposed group.")
            drop = y if keep == x else x
            self.values[keep] = [self.values[c][k] for k, c in enumerate(choices)]
            self.members[keep] = combined
            self.members.pop(drop)
            self.values.pop(drop)
            for i in combined:
                self.target[i] = keep
            for other in self.apart.pop(drop):
                self.apart[other].discard(drop)
                self.apart[other].add(keep)
                self.apart[keep].add(other)
        elif action == "separate":
            self.apart[x].add(y)
            self.apart[y].add(x)
        elif action == "defer":
            if self.status(a, b) == "defer":
                raise ValueError("Already deferred.")
        else:
            raise ValueError("Unknown action.")
        self.decisions[a, b] = action
        self.history.append(event)


def restore(dataset: Dataset, pairs, events):
    ids = range(1, len(dataset.rows) + 1)
    state = State(
        {i: i for i in ids},
        dict(enumerate(dataset.rows, 1)),
        {i: {i} for i in ids},
        {i: set() for i in ids},
        {},
        [],
    )
    valid = {(a, b) for a, b, *_ in pairs}
    stack = []
    for event in events:
        if event.get("action") == "undo":
            if not stack:
                raise ValueError("Nothing to undo.")
            stack.pop()
        else:
            stack.append(event)
    for event in stack:
        state.apply(event, valid)
    return state
