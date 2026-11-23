# cs-toolkit-ika

一個輕量級的資工基礎工具套件，提供二進位／十六進位轉換與常用數值統計函式。

## 安裝

```bash
pip install cs-toolkit-ika
```

## 使用範例

```python
from cs_toolkit_ika import (
    average,
    binary_to_decimal,
    binary_to_hex,
    decimal_to_binary,
    hex_to_binary,
    is_prime,
    median,
)

binary_to_hex("101010")          # "2A"
hex_to_binary("2A")              # "00101010"
binary_to_decimal("101010")      # 42
decimal_to_binary(42)            # "101010"
average([1, 2, 3, 4])            # 2.5
median([3, 1, 2])                # 2
is_prime(17)                     # True
```

所有函式皆為純函式，不依賴第三方套件。

## 授權

MIT License, Copyright (c) 2026 ika
