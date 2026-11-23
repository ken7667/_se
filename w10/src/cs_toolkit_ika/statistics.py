"""Small numeric helpers used in introductory computer science courses."""

from typing import Iterable

__all__ = ["average", "median", "is_prime"]


def average(values: Iterable[float]) -> float:
    """Return the arithmetic mean of ``values`` using compensated summation."""
    import math

    items = list(values)
    if not items:
        raise ValueError("values must not be empty")
    return math.fsum(items) / len(items)


def median(values: Iterable[float]) -> float:
    """Return the median of ``values``."""
    ordered = sorted(values)
    size = len(ordered)
    if size == 0:
        raise ValueError("values must not be empty")
    middle = size // 2
    if size % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2


def is_prime(number: int) -> bool:
    """Return ``True`` if ``number`` is a prime number."""
    if not isinstance(number, int) or isinstance(number, bool):
        raise TypeError("number must be an integer")
    if number < 2:
        return False
    if number % 2 == 0:
        return number == 2
    divisor = 3
    while divisor * divisor <= number:
        if number % divisor == 0:
            return False
        divisor += 2
    return True
