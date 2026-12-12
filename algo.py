"""Plain-Python algorithms toolkit for SeatDesk timetable and fare analysis."""
from collections.abc import Callable
from typing import Any


def merge_sorted(a: list[Any], b: list[Any], key: Callable[[Any], Any] = lambda x: x) -> list[Any]:
    """Merge two lists already sorted by `key` in one O(n + m) pass; ties take from `a` first."""
    merged: list[Any] = []
    i = 0
    j = 0
    len_a = len(a)
    len_b = len(b)

    while i < len_a and j < len_b:
        if key(a[i]) <= key(b[j]):
            merged.append(a[i])
            i += 1
        else:
            merged.append(b[j])
            j += 1

    if i < len_a:
        merged.extend(a[i:])
    if j < len_b:
        merged.extend(b[j:])
    return merged


def second_highest_fare(fares: list[int]) -> int | None:
    """Return the second-largest distinct fare in one O(n) pass, or None if fewer than two exist."""
    highest: int | None = None
    second: int | None = None

    for fare in fares:
        if highest is None or fare > highest:
            if highest is not None:
                second = highest
            highest = fare
        elif fare != highest and (second is None or fare > second):
            second = fare

    return second


def duplicate_bookings(bookings: list[dict[str, Any]]) -> list[tuple[int, int]]:
    """Return sorted (passenger_id, trip_id) pairs occurring more than once."""
    counts: dict[tuple[int, int], int] = {}
    for booking in bookings:
        pair = (booking["passenger_id"], booking["trip_id"])
        counts[pair] = counts.get(pair, 0) + 1
    return sorted(pair for pair, count in counts.items() if count > 1)


def pairs_for_budget_nested(fares: list[int], budget: int) -> tuple[list[tuple[int, int]], int]:
    """Find index pairs (i < j) summing to `budget` via nested loops; return (pairs, comparisons)."""
    pairs: list[tuple[int, int]] = []
    comparisons = 0
    n = len(fares)

    for i in range(n):
        for j in range(i + 1, n):
            comparisons += 1
            if fares[i] + fares[j] == budget:
                pairs.append((i, j))

    return pairs, comparisons


def pairs_for_budget_hashed(fares: list[int], budget: int) -> tuple[list[tuple[int, int]], int]:
    """Find index pairs (i < j) summing to `budget` via a hash map; return (sorted pairs, lookups)."""
    seen: dict[int, list[int]] = {}
    pairs: list[tuple[int, int]] = []
    lookups = 0

    for j, fare in enumerate(fares):
        lookups += 1
        complement = budget - fare
        if complement in seen:
            for i in seen[complement]:
                pairs.append((i, j))
        seen.setdefault(fare, []).append(j)

    pairs.sort()
    return pairs, lookups


def cosine_similarity(a: list[float], b: list[float]) -> float:
    """Compute cosine similarity from first principles; return 0.0 if either magnitude is 0."""
    dot = sum(x * y for x, y in zip(a, b))
    mag_a = sum(x * x for x in a) ** 0.5
    mag_b = sum(y * y for y in b) ** 0.5
    if mag_a == 0.0 or mag_b == 0.0:
        return 0.0
    return dot / (mag_a * mag_b)
