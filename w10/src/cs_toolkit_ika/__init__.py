"""cs-toolkit-ika: practical computer science utility functions."""

from .conversion import (
    binary_to_decimal,
    binary_to_hex,
    decimal_to_binary,
    decimal_to_hex,
    hex_to_binary,
    hex_to_decimal,
)
from .statistics import average, is_prime, median

__version__ = "0.1.0"

__all__ = [
    "__version__",
    "average",
    "binary_to_decimal",
    "binary_to_hex",
    "decimal_to_binary",
    "decimal_to_hex",
    "hex_to_binary",
    "hex_to_decimal",
    "is_prime",
    "median",
]
