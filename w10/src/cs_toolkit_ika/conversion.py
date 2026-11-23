"""Conversions between binary, decimal and hexadecimal representations."""

__all__ = [
    "binary_to_decimal",
    "binary_to_hex",
    "decimal_to_binary",
    "decimal_to_hex",
    "hex_to_binary",
    "hex_to_decimal",
]


def binary_to_decimal(binary: str) -> int:
    """Convert a base-2 string (e.g. ``"101010"``) to an integer."""
    if not isinstance(binary, str) or not binary or any(c not in "01" for c in binary):
        raise ValueError("binary must be a non-empty string containing only 0 and 1")
    return int(binary, 2)


def decimal_to_binary(value: int, width: int = 0) -> str:
    """Format an integer as a base-2 string, zero-padded to ``width`` digits."""
    if not isinstance(value, int) or isinstance(value, bool):
        raise TypeError("value must be an integer")
    if width < 0:
        raise ValueError("width must be non-negative")
    return format(value, "0{}b".format(width))


def binary_to_hex(binary: str) -> str:
    """Convert a base-2 string to uppercase hexadecimal, preserving leading zeros."""
    digits = binary_to_decimal(binary)
    return format(digits, "0{}X".format((len(binary) + 3) // 4))


def hex_to_binary(hex_string: str) -> str:
    """Convert a hexadecimal string to base-2, using four bits per hex digit."""
    value = hex_to_decimal(hex_string)
    return format(value, "0{}b".format(4 * len(hex_string)))


def hex_to_decimal(hex_string: str) -> int:
    """Convert a base-16 string (e.g. ``"2A"``) to an integer."""
    if not isinstance(hex_string, str) or not hex_string or any(
        c not in "0123456789abcdefABCDEF" for c in hex_string
    ):
        raise ValueError("hex_string must be a non-empty hexadecimal string")
    return int(hex_string, 16)


def decimal_to_hex(value: int, width: int = 0) -> str:
    """Format an integer as uppercase hexadecimal, zero-padded to ``width`` digits."""
    if not isinstance(value, int) or isinstance(value, bool):
        raise TypeError("value must be an integer")
    if width < 0:
        raise ValueError("width must be non-negative")
    return format(value, "0{}X".format(width))
