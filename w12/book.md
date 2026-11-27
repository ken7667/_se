# 從 LLM API 到 AI Agent 的系統建構指南

## 第一章：無狀態的 API 呼叫 (Stateless API Call)

> 本章任務：親眼證明「同一個程式、連續兩次呼叫，模型仍然不記得你上一句說了什麼」。

---

## 1.1 核心觀念：把 API 想成一個純函數（Pure Function）

### 1.1.1 沒有隱藏狀態的 f(prompt)

把提示詞（Prompt）簡寫為 `prompt`，再把 LLM（Large Language Model，大型語言模型）API（Application Programming Interface，應用程式介面）想成一個黑盒子（Black Box），它對外暴露的行為可以寫成：

```text
response = generate_content(model, system_instruction, prompt, config)
```

這裡沒有 `self.memory`，也沒有隱藏的 Session（工作階段）變數。你送什麼，它就根據什麼生成；你沒送的，它就不可能知道。這種特性叫做無狀態（Stateless），而接近數學上的純函數（Pure Function）：相同輸入決定相同的輸出分布（Output Distribution），函式本身不保留狀態（State）。

需要澄清的是：模型解碼（Decoding）時通常有隨機取樣（Sampling），所以同一句話不一定逐字得到相同結果。Temperature（溫度參數）與 Seed（種子）可以讓輸出更穩定，但它們只控制抽樣行為，**不能創造記憶**。無狀態說的是「跨越兩次呼叫時，沒有延續上一句的狀態」，不是「每次答案都一模一樣」。

### 1.1.2 你必須自己送出的三樣東西

| 名稱 | 白話解釋 | 在請求中的位置 | 會自動跨呼叫保留嗎？ |
| --- | --- | --- | --- |
| 提示詞（Prompt） | 使用者這一次想問的話 | `contents` 欄位（Field） | 不會 |
| 系統指令（System Instruction） | 設定角色、語氣、輸出格式的優先指令（Instruction） | `system_instruction` 欄位 | 不會，每次都要重送 |
| 權杖（Token） | 模型實際讀取的文字單位，不是單純的「字數」 | 不是欄位，是計量單位 | 不保留，但決定能否放進上下文窗口（Context Window） |

模型不看「字元」，它看的是權杖。伺服器端會用分詞器（Tokenizer）把你的字串切成整數的權杖 ID（Token ID），再轉成嵌入向量（Embedding）送進模型。上下文窗口（Context Window）限制的是「輸入權杖 + 輸出權杖」的總量；超過就必須截斷（Truncation）或摘要壓縮（Summarization）。這兩個技巧要到第二章才會正式登場。

一個常被忽略的細節：系統指令也不是永久設定（Persistent Setting）。如果你只在第一次呼叫時寫「請用繁體中文回答」，第二次呼叫沒有重送，模型就沒有義務遵守。

### 1.1.3 為什麼故意設計成無狀態？

這不是缺陷，而是典型 REST API（Representational State Transfer API，表徵狀態轉移應用程式介面）的取捨：伺服器不必記得你是誰，每一個請求（Request）自己帶完整脈絡，才能水平擴充（Horizontal Scaling）。

因此「記憶」的所有權（Ownership）在客戶端（Client）手上，也就是你的 Python 程式。框架幫你做的事，其實只是偷偷幫你維護一個 `messages[]` 陣列；既然如此，我們就先親手做一次，才知道框架到底幫我們省了什麼。

---

## 1.2 資料流向圖（Data Flow Diagram）

```text
+--------------------------------+
| 本地端 Python 程式              |
| (Local Python Script)          |
| prompt = "我的名字是小明..."    |
+----------------+----------------+
                 | 1. 組裝 JSON（JavaScript Object Notation）Payload（請求主體）
                 |    { "contents": ..., "systemInstruction": ... }
                 v
+--------------------------------+
| HTTP Request                   |
| (Hypertext Transfer Protocol)  |
| POST /models/gemini-...        |
| Header（請求標頭）: API Key     |
+----------------+----------------+
                 | 2. 透過 TLS (Transport Layer Security) 傳輸
                 v
+--------------------------------+
| LLM 伺服器                     |
| (LLM Server)                   |
| Tokenizer -> Token ID          |
| 逐 Token 生成 (Generation)     |
+----------------+----------------+
                 | 3. HTTP Response（回應）, 格式為 JSON
                 |    { "text": "好的，小明..." }
                 v
+--------------------------------+
| 本地端 Python 程式              |
| response.text                  |
| 列印結果；但沒有存 q1          |
+--------------------------------+
```

關鍵在於：第 1 次與第 2 次走的是兩條**獨立箭頭**。第二條不會自動攜帶第一條的 `contents`。SDK 只是幫你把 Python 字典（Dictionary）序列化（Serialization）成 JSON，再反序列化（Deserialization）回 Python 物件，它不會替你記得對話。

---

## 1.3 實作：金魚腦實驗（Goldfish Memory Experiment）

### 1.3.1 執行前準備

在終端機（Terminal）安裝官方套件並設定 API 金鑰（API Key）：

```bash
pip install google-genai
```

Windows PowerShell（Windows 命令列）：

```powershell
$env:GEMINI_API_KEY = "你的 API 金鑰"
```

macOS / Linux：

```bash
export GEMINI_API_KEY="你的 API 金鑰"
```

程式中的 `GEMINI_MODEL` 是選用的環境變數（Environment Variable），預設為 `gemini-3.8-flash`（2026-11 官方現行建議）。舊的 `gemini-2.0-flash` 已於 2026-06-01 關閉（Shut down），請勿再用作預設值；若你的帳號沒有該型號，再換成目前可用的 Gemini 型號即可。

### 1.3.2 可執行程式碼

```python
# -*- coding: utf-8 -*-
"""
金魚腦實驗 (Goldfish Memory Experiment)
目的：用兩次獨立呼叫 (Independent Call) 證明 LLM API 預設沒有對話記憶 (Conversation Memory)。
"""
import os

from google import genai
from google.genai import types

# SDK（Software Development Kit，軟體開發工具包）只負責發出 HTTP Request
# (Hypertext Transfer Protocol Request)，它會組出 JSON Payload（請求主體），
# 但不會把 q1 偷偷塞進 q2。Client（客戶端）必須自己管理 State（狀態）。
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")

# System Instruction（系統指令）在每次呼叫都要重送；
# 它不是永久設定 (Persistent Setting)，也不算對話記憶。
SYSTEM_INSTRUCTION = "你是一位簡潔的助理。請直接回答，不要多說。"

api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    raise SystemExit("請先設定環境變數 (Environment Variable) GEMINI_API_KEY 後再執行。")

# Client（客戶端物件）可以被重複使用；
# 但「重複使用同一個物件」不等於「模型記得上一句話」。
client = genai.Client(api_key=api_key)

# GenerateContentConfig（生成設定）會被放進同一個 JSON Payload。
config = types.GenerateContentConfig(system_instruction=SYSTEM_INSTRUCTION)


def ask(question: str) -> str:
    """送出一次 Prompt（提示詞）並回傳純文字；型別提示 (Type Hint): str -> str。"""
    # 關鍵：contents 只放這一次的 question（Prompt）。
    # 我們沒有 messages[]（訊息陣列），也沒有 Session（工作階段）
    # 或預設的 History（歷史），所以第 2 次呼叫的 JSON Payload 裡
    # 完全看不到第 1 次的 q1。這正是 Stateless（無狀態）的行為。
    response = client.models.generate_content(
        model=MODEL,
        contents=question,
        config=config,
    )
    # response.text 是 HTTP Response（回應）中被解出的文字欄位，可能為 None。
    return response.text or ""


q1 = "我的名字是小明，請記住。"
q2 = "我叫什麼名字？"

print("=== 第 1 次呼叫 (Call #1) ===")
print("我：", q1)
print("模型：", ask(q1))

print("\n=== 第 2 次呼叫 (Call #2) ===")
print("我：", q2)
print("模型：", ask(q2))

print(
    "\n觀察 (Observation)：第 2 次呼叫沒有收到 q1，"
    "模型通常會回答「我不知道」或請你再說一次，這就是無狀態 (Stateless) 的金魚腦。"
)
```

### 1.3.3 預期結果與判讀

```text
=== 第 1 次呼叫 (Call #1) ===
我： 我的名字是小明，請記住。
模型： 好的，小明，我記住了。

=== 第 2 次呼叫 (Call #2) ===
我： 我叫什麼名字？
模型： 我不知道；你還沒有告訴我你的名字。
```

你的輸出不會與上面逐字相同，因為模型仍有隨機取樣。但重點是：第 2 次呼叫不會穩定說出「小明」。若它碰巧猜對，請換成更獨特的情報再試，例如把 `q1` 改成「我的代號是 ZX-7793，請記住。」、把 `q2` 改成「我的代號是什麼？」。

真正的證據不是模型的回答文字，而是你送出去的資料：兩次呼叫的 `contents` 分別是各自的問題，沒有人把 `q1` 放進第二次。

---

## 1.4 常見誤解與除錯（Misconception & Debugging）

| 誤解 | 正確理解 |
| --- | --- |
| 「我重複用同一個 `client`，所以它應該記得。」 | `client` 只保存連線設定（Configuration）與認證（Authentication），不保存逐輪對話。 |
| 「系統指令設一次就永久生效。」 | 它和提示詞一樣，每一次 HTTP Request 都要重新送出。 |
| 「模型有時回答得很像記得，代表它有記憶。」 | 那通常是從 `q2` 本身的語意推測，不是讀到 `q1`。 |
| 「亂數代表伺服器有狀態。」 | 亂數只影響抽樣，與跨越呼叫的狀態無關。 |

除錯（Debugging）時最有效的一句話是：**先把你要送的 JSON 印出來，再問「這個 JSON 裡看得到上一句嗎？」** 看得到，才是記憶；看不到，就是無狀態。

---

## 1.5 小結與練習（Summary & Exercise）

### 小結

- LLM API 是無狀態（Stateless）的純函數（Pure Function）：它只處理你這一次送來的內容。
- 提示詞（Prompt）、系統指令（System Instruction）都必須每次重送；權杖（Token）是模型真正的讀取單位。
- 記憶的所有權在客戶端（Client）。框架沒有魔法，它只是幫你維護 `messages[]`。
- 下一步：把 `q1` 與 `q2` 放進同一個請求，你就已經踏進第二章了。

### 練習

1. 把 `q1` 與 `q2` 用換行串成**一個** Prompt 再呼叫一次，觀察答案立刻變正確。想想看：如果每次都要手動串接，程式該怎麼自動化？
2. 在 `SYSTEM_INSTRUCTION` 加入「回答不超過 10 個字」，確認兩次呼叫都遵守；若只改第一次，第二次就會失效。
3. 故意把 `MODEL` 設成不存在的值，觀察 API 回傳的錯誤（Error）JSON 結構，為第三章的錯誤處理做準備。

---

## 第二章：賦予記憶與上下文管理 (Conversation Memory & Context Management)

> 本章任務：把第一章親手串接的動作，交給 Python 程式自動維護；你會得到一只會「記得剛剛說過什麼」的終端機聊天機器人（Terminal Chatbot）。

### 2.1 核心觀念：AI 記憶（AI Memory）的真相、角色權限（Role Permissions）與對話歷史（Conversation History）

#### 2.1.1 模型仍然無狀態，記憶在你的 Python 端

第一章的結論是：LLM（Large Language Model，大型語言模型）API（Application Programming Interface，應用程式介面）不會記得上一句。第二章不是把模型改造成有記憶，而是把「重送整份歷史」這件事自動化。

所謂的 AI 記憶（AI Memory），真相是一只訊息陣列（Messages Array）：

```text
messages = [
    { role: "system",    ... },   # 概念上存在；在 google-genai 中放進 config
    { role: "user",      "我叫小明，請記住。" },
    { role: "assistant", "好的，小明。" },   # Gemini 用 "model"
    { role: "user",      "我叫什麼名字？" },
]
response = send(config + messages)  # 每次都整份重送
```

模型本身依然是無狀態（Stateless）的。記憶的所有權（Ownership）仍然在客戶端（Client）；不同的是，現在這個客戶端有一個 Python list（串列）幫你保存狀態（State）。每次呼叫前，程式把整份對話歷史（Conversation History）重新打包進 HTTP Request（Hypertext Transfer Protocol Request），模型才「看起來」記得。

> 在 `google-genai` 的實作裡，`system` 放在 `GenerateContentConfig`（生成設定）的 `system_instruction`；`user` 與 `model` 放進 `contents`。兩者合起來才是完整請求。這不是特例，而是 Gemini API 的設計：系統指令（System Instruction）不佔用 `contents` 的角色位置。

#### 2.1.2 角色權限 (Role Permissions)

對話不只是「一堆字」，每一則訊息都帶一個角色（Role）。角色決定這段文字在模型眼中的分量：

| 角色（Role） | 誰產生 | 作用 | 權限與優先級（Priority） |
| --- | --- | --- | --- |
| `system`／系統指令（System Instruction） | 開發者（Developer） | 設定人格、格式、禁止事項 | 最高優先；但每次呼叫都要重送，不是永久設定 |
| `user`／使用者（User） | 人類（Human）或前端程式 | 提出問題、提供新資料 | 是「需求來源」，不能被模型自己覆寫（Override） |
| `assistant`／`model`／模型回覆（Model Response） | 模型先前的輸出 | 成為後續對話的脈絡（Context） | 只是歷史紀錄，不是新的系統指令 |

這裡有個初學者常踩的坑：模型回覆被放回 `messages` 後，的確會影響下一次回答，但它的身分是「曾經說過的話」，不是「新的命令」。如果把使用者輸入假裝成 `system`，就可能造成提示詞注入（Prompt Injection）——使用者用語言讓模型忽略原本規則。角色權限（Role Permissions）存在的目的，就是讓程式碼能清楚區分「誰有資格下規則」。

> 名稱差異：OpenAI 風格常用 `assistant` 代表模型回覆；Gemini API 使用 `model`。兩者語意相同，切換 API 時要記得改。

#### 2.1.3 對話歷史就是你的狀態容器

把第一章的 `q1`、`q2` 放進同一份 `messages` 後，模型第二次就能回答「你叫小明」。差別不在模型，而在你送出去的資料：

```text
第一章：send("我叫什麼名字？")                    -> 金魚腦
第二章：send([U1, M1, "我叫什麼名字？"])          -> 記得小明
```

因此，記憶模組（Memory Module）的最小實作，其實就是「一個 list（串列）＋兩個 append」：使用者說完 append 一次，模型回完再 append 一次。剩下的問題只有一個——這個 list 會一直長大。

### 2.2 手動實作記憶模組（Memory Module）：資料流向與膨脹（Payload Growth）

#### 2.2.1 資料流向圖 (Data Flow Diagram)

下圖用 `U` 代表使用者訊息（User Message）、`M` 代表模型訊息（Model Message）。系統指令（System Instruction）固定在 `config`，每輪都重送，不進 `messages`。

```text
[config] system_instruction  --+
                               |  (每輪重送，永遠存在)
                               v
第 1 輪 (Turn #1)
  user: "我叫小明，請記住。"  --append--> messages[] = [ U1 ]          (1 筆)
  send( config + [U1] )  --> LLM Server --> "好的，小明。"
  model: "好的，小明。"       --append--> messages[] = [ U1, M1 ]      (2 筆)

第 2 輪 (Turn #2)
  user: "我叫什麼名字？"      --append--> messages[] = [ U1, M1, U2 ]  (3 筆)
  send( config + [U1,M1,U2] ) --> LLM Server --> "你叫小明。"
  model: "你叫小明。"         --append--> messages[] = [ U1, M1, U2, M2 ] (4 筆)

第 N 輪 (Turn #N)
  messages[] = [ U1, M1, U2, M2, ..., UN, MN ]  -> 共 2N 筆
  send 前的筆數: 1 -> 3 -> 5 -> 7 -> ... -> 2N-1
```

這就是請求主體膨脹（Payload Growth）：每輪對話新增兩筆訊息，送出量呈現 O(N) 的線性成長（Linear Growth，Big O 表示法）。

#### 2.2.2 為什麼記憶會變貴、變慢、報錯

- **費用（API Cost）**：API 通常以權杖計價（Token-based Pricing）。你第 10 輪仍然要把前 9 輪的舊權杖重送一次，等於為舊對話重複付費。
- **延遲（Latency）**：請求主體（Payload）越大，網路傳輸（Network Transfer）與模型預填充（Prefill）時間越長，回覆就越慢。
- **錯誤（Error）**：上下文視窗（Context Window）有上限。輸入權杖 + 輸出權杖超過上限，供應商（Provider）會回傳類似 `maximum context length exceeded` 的錯誤。
- **注意力稀釋（Attention Dilution）**：即使沒超上限，過長歷史也可能讓模型忽略前面的關鍵句子；研究上稱為遺失在中間（Lost in the Middle）。

所以「有記憶」只是第一步，「管理記憶」才是工程問題。

### 2.3 上下文窗口（Context Window）與權杖上限（Token Limit）

兩個常被混用的名詞，先分清楚：

| 項目 | 由誰決定 | 你能控制嗎？ |
| --- | --- | --- |
| 上下文窗口（Context Window） | 模型架構（Model Architecture） | 只能靠選模型改變 |
| 權杖上限（Token Limit） | API 供應商（Provider）的硬性限制（Hard Limit） | 不能超過，超過就報錯 |
| 實際送出的權杖數 | 你的 `messages` 串列 | 可以，靠記憶管理策略裁剪 |

模型不看「字元數」，它看權杖（Token）。以中文來說，一個權杖可能是一兩個字，也可能只是一個詞的一部分；精確數量要用分詞器（Tokenizer）計算。實務上要保留一塊輸出預算（Output Budget）：若視窗可容納 8,000 個權杖，不要把所有額度都塞進輸入，否則模型沒有空間生成回覆，一樣會超上限。

> 計費單位是權杖，不是訊息筆數。因此「只砍掉 3 筆訊息」不一定省很多；砍掉的若是長篇回覆，節省效果才明顯。

### 2.4 記憶管理策略（Memory Management Strategy）：滑動視窗（Sliding Window）與其他取捨

#### 2.4.1 滑動視窗 (Sliding Window)

滑動視窗（Sliding Window）的想法很直觀：與其保留永遠成長的歷史，不如只留一個固定大小的視窗。系統指令（System Instruction）放在 `config`，因此永遠不會被裁掉；`messages` 只保留最近 N 筆（例如 N = 6，也就是最近 3 輪）。

```text
MAX_HISTORY = 6   # 偶數，方便維持 user/model 配對（Pairing）

原本:      [ U1, M1, U2, M2, U3, M3 ]           (6 筆)
加入 U4:   [ U1, M1, U2, M2, U3, M3, U4 ]       (7 筆)
多出 1 筆 -> 改丟 2 筆（避免拆開配對）:
裁剪後:    [ U2, M2, U3, M3, U4 ]               (5 筆)
加入 M4:   [ U2, M2, U3, M3, U4, M4 ]           (6 筆)
```

為什麼要多丟一筆？因為 `user` 與 `model` 通常成對出現。若只丟掉最前面的 `U1`，剩下會從 `M1` 開始，角色順序就變成 model → user，某些 API 會拒絕或行為不穩定。程式碼會用 `drop_count % 2` 檢查，奇數時補成偶數。

優點是記憶占用固定、實作簡單、成本可控：空間複雜度（Space Complexity）為 O(1)。缺點也很明顯：視窗外的早期資訊會被遺忘，例如一開始說的代號「ZX-7793」。這就是短期記憶（Short-term Memory）的本質。

#### 2.4.2 其他策略簡述

- **截斷（Truncation）**：從最舊的訊息一路刪到低於預算。簡單，但可能把一句話切一半。
- **摘要壓縮（Summarization）**：請模型把舊對話濃縮成一則摘要訊息（Summary Message），再保留摘要 + 最近視窗。省空間，但要多花一次 API 呼叫。
- **權杖預算（Token Budget）**：送出前先用分詞器（Tokenizer）算權杖數，並預留輸出空間；比「用筆數猜」可靠。
- **檢索式長期記憶（Retrieval-based Long-term Memory）**：把重要事實存到向量資料庫（Vector Database），需要時再檢索（Retrieval）回來。本章不實作，但你現在已經知道它的起點也是 `messages`。

### 2.5 練習：有短期記憶的終端機聊天機器人（Terminal Chatbot）

#### 2.5.1 執行方式

沿用第一章的環境即可。把下方程式碼存成 `chat_memory.py`，然後執行：

```powershell
$env:GEMINI_API_KEY = "你的 API 金鑰"
py chat_memory.py
```

試著依序輸入：「我的代號是 ZX-7793。」→「我的代號是什麼？」→ 再連續問幾題無關問題，你會看到代號被擠出視窗後，模型就忘記了。

#### 2.5.2 程式碼

```python
# -*- coding: utf-8 -*-
"""
短期記憶聊天機器人 (Short-term Memory Chatbot)
- Python list（串列）充當訊息陣列 (Messages Array)，也就是記憶模組 (Memory Module)。
- while True 迴圈 (while Loop) 持續讀取終端機輸入 (Terminal Input)。
- 滑動視窗 (Sliding Window) 只保留最近 MAX_HISTORY 筆訊息。
- 完全不用 LangChain 等框架 (Framework)：記憶由本程式自己管理。
"""
import os

from google import genai
from google.genai import types

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")

# 最近 6 筆 = 最近 3 輪對話 (3 Turns)，每一輪含 1 筆 user + 1 筆 model。
MAX_HISTORY = 6

SYSTEM_INSTRUCTION = (
    "你是一位簡潔且有記憶的助理。"
    "請根據對話歷史 (Conversation History) 回答，不要編造從未提過的資訊。"
)

api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    raise SystemExit("請先設定環境變數 (Environment Variable) GEMINI_API_KEY。")

# Client（客戶端物件）可重複使用；它只保存連線設定 (Configuration) 與認證 (Authentication)。
client = genai.Client(api_key=api_key)

# GenerateContentConfig（生成設定）承載 System Instruction（系統指令）。
# 關鍵設計：系統指令放在 config，不在 messages 串列中，
# 所以滑動視窗 (Sliding Window) 裁剪時永遠不會把它裁掉。
config = types.GenerateContentConfig(system_instruction=SYSTEM_INSTRUCTION)

# messages 是 Python list（串列），充當記憶模組 (Memory Module)。
# 每個元素都是 types.Content（內容物件），role（角色）只使用 "user" 或 "model"。
# Gemini API 用 "model" 代表模型回覆 (Model Response)；其他 API 可能用 "assistant"。
messages: list[types.Content] = []


def trim_history() -> None:
    """套用滑動視窗 (Sliding Window)，並以 user/model 配對 (Pairing) 為單位丟棄舊紀錄。"""
    drop_count = len(messages) - MAX_HISTORY
    if drop_count <= 0:
        return

    # 若多出的筆數是奇數就補成偶數，避免把 user/model 配對拆開。
    if drop_count % 2 == 1:
        drop_count += 1

    # del messages[:drop_count] 是原地更新 (In-place Update)，
    # 所有參考同一個 list 的變數都會看到裁剪後的結果。
    del messages[:drop_count]


def add_message(role: str, text: str) -> None:
    """新增一則訊息 (Message) 並立即裁剪。型別提示 (Type Hint): str, str -> None。"""
    # types.Part.from_text() 把純文字包成 Part（內容片段）。
    # 一個 Content（內容物件）可含多個 Part；多模態 (Multimodal) 時會用到。
    message = types.Content(role=role, parts=[types.Part.from_text(text=text)])
    messages.append(message)
    trim_history()


def chat_once() -> str:
    """把整份訊息陣列重新打包送出，回傳模型回覆 (Model Response)。"""
    # 每次都傳「目前的完整歷史」+ config，而不是只傳最新一句。
    # 這正是第一章金魚腦實驗所缺少的動作。
    response = client.models.generate_content(
        model=MODEL,
        contents=messages,
        config=config,
    )
    # response.text 是 HTTP Response（回應）中的純文字欄位，可能為 None。
    return response.text or ""


print("短期記憶聊天機器人啟動。輸入 exit / quit / bye 結束。")

while True:
    # input() 是阻塞式輸入/輸出 (Blocking I/O)：會等待使用者打字並按 Enter。
    user_text = input("你：").strip()

    if user_text.lower() in {"exit", "quit", "bye"}:
        print("Bot：再見，我會記得剛剛的對話直到程式結束為止。")
        break

    if not user_text:
        continue

    # 1) 先把使用者訊息寫入記憶，再依滑動視窗裁剪。
    add_message("user", user_text)

    # 2) 用整份記憶呼叫 API，模型才看得到前面說過的話。
    reply = chat_once()

    # 3) 把模型回覆也寫回記憶，下一次才看得到自己說過什麼。
    add_message("model", reply)

    print("Bot：", reply)
    print(f"[除錯 Debug] 目前保留 {len(messages)}/{MAX_HISTORY} 筆訊息\n")
```

#### 2.5.3 小結

- AI 記憶（AI Memory）不是模型能力，而是程式每次重送訊息陣列（Messages Array）的效果。
- 角色權限（Role Permissions）要分明：`system` 管規則、`user` 提需求、`model` 只是歷史。
- 上下文視窗（Context Window）與權杖上限（Token Limit）讓記憶必須被管理；越長越貴、越慢、越容易出錯。
- 滑動視窗（Sliding Window）用固定 space 換取可控成本，代價是遺忘早期資訊。

#### 2.5.4 練習

1. 把 `MAX_HISTORY` 改成 `2`，觀察模型何時開始忘記代號；再改成 `10`，比較回覆品質與延遲。
2. 在 `trim_history()` 裡印出被丟掉的訊息，親眼確認 user/model 配對沒有被拆開。
3. 把 `SYSTEM_INSTRUCTION` 改成「的回答必須加前綴 [Bot]」，確認每次呼叫都遵守——再次驗證系統指令（System Instruction）必須重送。

---

## 第三章：長出手腳與工具呼叫 (Tool Use / Function Calling)

> 本章任務：讓模型從「只會說」變成「會請你幫它做」。注意，長出手腳的不是模型，而是你的 Python。

### 3.1 核心觀念：打破玻璃罐（Glass Jar）、工具宣告（Tool Declaration）與回傳機制

#### 3.1.1 玻璃罐裡的模型，與結構化輸出（Structured Outputs）

把 LLM（Large Language Model，大型語言模型）想成關在玻璃罐（Glass Jar）裡的專家：它讀過很多書，看得懂你貼在罐外的說明，但**沒有手、沒有電話**——不能執行程式碼（Code Execution），也不能連網（Network Access）。它只有輸入/輸出（Input/Output, I/O）介面：你送文字進去，它吐文字出來。

所以當你問「現在幾點？」時，模型不知道真實時間。若沒有工具，它只能猜，而猜測就是幻覺（Hallucination）。工具呼叫（Tool Use / Function Calling）的真相不是模型突然長出手，而是模型學會寫一張格式極為規矩的便條：

```json
{ "name": "get_current_time", "args": {} }
```

這張便條叫做結構化輸出（Structured Outputs）：不是自然語言（Natural Language），而是可以讓程式直接解析（Parse）的 JSON（JavaScript Object Notation）物件。模型說的是「請幫我執行 `get_current_time`」，真正按下執行鍵的是本地端（Local-side）Python。

#### 3.1.2 工具說明書：介面描述檔（JSON Schema / Tool Declaration）

模型怎麼知道有哪些工具可用？你必須在請求裡附上說明書，稱為工具宣告（Tool Declaration）或函式宣告（Function Declaration）。說明書的核心是一個遵循開放 API 規範（OpenAPI Specification）的 JSON Schema（JSON 結構描述），內容至少包含：

| 欄位 | 中文 | 範例 | 為什麼重要 |
| --- | --- | --- | --- |
| `name` | 名稱（Name） | `calculate_bmi` | 本地程式靠它查表派遣（Dispatch），必須唯一 |
| `description` | 功能描述（Description） | 「依體重與身高計算 BMI」 | 模型據此判斷「什麼時候該用這把工具」 |
| `parameters_json_schema` | 參數型別（Parameters） | `weight_kg: number` | 告訴模型要蒐集哪些值、型別（Type）為何；新版 `google-genai` 的欄位名稱 |
| `required` | 必填欄位（Required Fields） | `["weight_kg", "height_cm"]` | 避免模型漏送參數，導致本地執行失敗 |

Description 寫得越具體，模型選工具越準。例如與其寫「計算」，不如寫「根據體重（公斤）與身高（公分）計算身體質量指數（Body Mass Index, BMI）並回傳體位評估（Body Weight Status）」。若參數只能取幾個固定值，還可以用枚舉（Enum）明確列出，準確度會比純文字描述更好。

> 關鍵觀念：工具宣告是**給模型看的說明書**，不是給使用者看的。模型不會執行它，只會依照它生成呼叫指令。

#### 3.1.3 結果回傳：觀察結果（Observation）/ 函式回應（Function Response）

本地函式跑完之後，流程還沒結束。因為 LLM 依然是無狀態（Stateless）的，它不會記得你剛剛在 Python 裡算出的結果。你必須把結果包成函式回應（Function Response），也常稱為觀察結果（Observation），塞回對話紀錄（Conversation History），再呼叫一次 API。

```text
contents = [
    user_content,                 # 使用者的原始問題
    model_content,                # 模型回傳的 functionCall（模型訊息 Model Message）
    function_response_content,    # 本地執行結果（通常也用 user 角色承載）
]
final_response = send(contents, tools=[tool])
print(final_response.text)        # 最終自然語言回答 (Natural Language Response)
```

第二次呼叫時，模型同時看得到「使用者問什麼」「自己決定呼叫什麼」「本地回傳什麼」，才能把真實數據組織成人類看得懂的答案。少了這一步，模型只會再次猜測——等於白長了手腳。

> 角色差異：OpenAI 風格常用 `tool` 角色承載函式回應（工具訊息 Tool Message）；Gemini API 的官方範例使用 `user` 角色加上 `Part.from_function_response()`。語意相同，都是「把外部結果放回對話」。

### 3.2 完整資料流向圖：兩階段握手（Two-Step Handshake）

下圖是本章最重要的一張圖。請注意：**模型從頭到尾都沒有執行任何程式**，它只做了兩次文字生成。

```text
[User] "現在幾點？我 70kg、175cm 的 BMI 是多少？"
   |
   | 1. 組裝：訊息陣列 + 工具說明書 (Tool Declaration / JSON Schema)
   v
+------------------------------------------------------+
| HTTP Request #1 (POST generateContent)               |
| { "contents": [user],                                 |
|   "tools": [get_current_time, calculate_bmi] }        |
+---------------------------+--------------------------+
                            v
+------------------------------------------------------+
| LLM Server：選工具，不執行                           |
| 結構化輸出 (Structured Outputs)，可能平行：          |
| functionCall #1: get_current_time({})                 |
| functionCall #2: calculate_bmi(70, 175)               |
+---------------------------+--------------------------+
                            v
+------------------------------------------------------+
| 本地端 Python：對照白名單 (Allowlist) 執行函式        |
| result_1 = get_current_time()                        |
| result_2 = calculate_bmi(70, 175)                    |
+---------------------------+--------------------------+
                            v
+------------------------------------------------------+
| HTTP Request #2：把兩筆 Observation 塞回訊息陣列      |
| contents = [ user,                                   |
|              model(functionCall x2),                  |
|              user(functionResponse x2) ]              |
+---------------------------+--------------------------+
                            v
+------------------------------------------------------+
| LLM Server：讀取真實結果，組織最終回答                |
| "現在是 15:04:05；你的 BMI 約 22.9，屬於正常範圍。"  |
+------------------------------------------------------+
```

如同上圖，模型可能一次回傳多個呼叫指令，稱為並行工具呼叫（Parallel Function Calling）。程式碼會用 `for call in response.function_calls` 全部處理，再一次把多筆函式回應送回去。

### 3.3 實作：時間與 BMI（Body Mass Index，身體質量指數）工具（Time & BMI Tools）

#### 3.3.1 執行方式

延續前兩章的 `google-genai` 環境。把下方程式碼存成 `tool_demo.py`：

```powershell
$env:GEMINI_API_KEY = "你的 API 金鑰"
py tool_demo.py
```

程式會一個來回就結束；你可以把 `USER_PROMPT` 改成「我現在幾點？」或「幫我算 65kg、170cm 的 BMI」分別觀察單一工具與雙工具的情境。

#### 3.3.2 程式碼

```python
# -*- coding: utf-8 -*-
"""
工具呼叫示範 (Tool Use / Function Calling Demo)
- 定義兩個本地函式 (Local Functions)：get_current_time()、calculate_bmi()。
- 把函式寫成工具宣告 (Tool Declaration / JSON Schema) 給模型看。
- 模型回傳 function_call 時，由本地端 (Local-side) 派遣執行，再把 Observation 送回。
- 完全不用 LangChain 等框架 (Framework)；握手流程由本程式自己控制。
"""
import os
from datetime import datetime

from google import genai
from google.genai import types

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
MAX_HANDSHAKES = 3  # 迭代上限 (Max Iterations)，避免工具互相呼叫導致無限迴圈

USER_PROMPT = "現在幾點？另外幫我算 70 公斤、175 公分的 BMI 並告訴我體位評估。"

SYSTEM_INSTRUCTION = (
    "你是一位嚴謹的助理。需要精確時間或 BMI 計算時，"
    "必須呼叫工具 (Tool)，絕對不要憑記憶猜測。"
)


def get_current_time() -> str:
    """取得本地系統的精確時間 (Precise Local Time)，含時區 (Timezone) 與微秒 (Microsecond)。"""
    # astimezone() 補上本地時區 (Local Timezone)；timespec="microseconds" 保留微秒精度。
    return datetime.now().astimezone().isoformat(timespec="microseconds")


def calculate_bmi(weight_kg: float, height_cm: float) -> dict:
    """計算身體質量指數 (Body Mass Index, BMI) 並回傳體位評估 (Body Weight Status)。"""
    # 防呆驗證 (Validation)：除以 0 會拋出例外 (Exception)，先擋下來。
    if weight_kg <= 0 or height_cm <= 0:
        return {"error": "體重與身高必須大於 0 (Must be greater than 0)。"}

    height_m = height_cm / 100
    bmi = weight_kg / (height_m ** 2)

    # 採用常見成人分級 (Adult Categories)：過輕 / 正常 / 過重 / 肥胖。
    if bmi < 18.5:
        category = "體重過輕 (Underweight)"
    elif bmi < 24:
        category = "正常範圍 (Normal)"
    elif bmi < 27:
        category = "過重 (Overweight)"
    else:
        category = "肥胖 (Obese)"

    return {
        "bmi": round(bmi, 2),
        "category": category,
        "weight_kg": weight_kg,
        "height_cm": height_cm,
    }


# 白名單 (Allowlist)：只允許模型呼叫這兩個函式。
# 這是最小安全管理 (Security Management)：模型給的名字只能查表，不能直接 eval()。
LOCAL_FUNCTIONS = {
    "get_current_time": get_current_time,
    "calculate_bmi": calculate_bmi,
}


def time_declaration() -> types.FunctionDeclaration:
    """產生 get_current_time 的工具宣告 (Function Declaration)。"""
    return types.FunctionDeclaration(
        name="get_current_time",
        description=(
            "取得本地系統目前的精確日期與時間，含時區。"
            "使用者問『現在幾點』或『今天日期』時使用。"
        ),
        # 此函式沒有參數 (No Parameters)，所以用空 object。
        parameters_json_schema={"type": "object", "properties": {}, "required": []},
    )


def bmi_declaration() -> types.FunctionDeclaration:
    """產生 calculate_bmi 的工具宣告，內含 JSON Schema (JSON 結構描述)。"""
    return types.FunctionDeclaration(
        name="calculate_bmi",
        description=(
            "根據體重（公斤）與身高（公分）計算 BMI 與體位評估。"
            "使用者提供體重與身高並詢問 BMI 時使用。"
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {
                "weight_kg": {
                    "type": "number",
                    "description": "體重，單位公斤 (kg)，必須大於 0。",
                },
                "height_cm": {
                    "type": "number",
                    "description": "身高，單位公分 (cm)，必須大於 0。",
                },
            },
            "required": ["weight_kg", "height_cm"],
        },
    )


def dispatch(name: str, args: dict) -> dict:
    """依名稱派遣 (Dispatch) 到本地函式，並做例外處理 (Exception Handling)。"""
    func = LOCAL_FUNCTIONS.get(name)
    if func is None:
        # 未知函式 (Unknown Function)：不要執行，直接把錯誤回給模型。
        return {"error": f"未知函式 (Unknown Function): {name}"}

    try:
        # **args 把模型給的字典展開成關鍵字參數 (Keyword Arguments)。
        return func(**args)
    except TypeError as exc:
        # 參數錯誤 (Argument Error)：例如模型漏送 height_cm。
        return {"error": f"參數錯誤 (Argument Error): {exc}"}


api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    raise SystemExit("請先設定環境變數 (Environment Variable) GEMINI_API_KEY。")

client = genai.Client(api_key=api_key)

# Tool（工具物件）把多個 FunctionDeclaration 包起來，放進 GenerateContentConfig（生成設定）。
tool = types.Tool(function_declarations=[time_declaration(), bmi_declaration()])
config = types.GenerateContentConfig(
    system_instruction=SYSTEM_INSTRUCTION,
    tools=[tool],
)

# contents 是訊息陣列 (Messages Array)，型別為 Content（內容物件）的 list（串列）。
contents: list[types.Content] = [
    types.Content(
        role="user",
        parts=[types.Part.from_text(text=USER_PROMPT)],
    )
]

print("使用者：", USER_PROMPT)

for handshake in range(1, MAX_HANDSHAKES + 1):
    response = client.models.generate_content(
        model=MODEL,
        contents=contents,
        config=config,
    )

    # function_calls 是模型回傳的呼叫指令串列 (List of FunctionCall)；可能是 None。
    calls = response.function_calls or []

    if not calls:
        # 沒有呼叫指令，代表模型已經產出最終自然語言回答 (Natural Language Response)。
        print("Bot：", response.text or "")
        break

    # 把模型的 functionCall 訊息先放回陣列：
    # candidates[0] 是候選回應 (Candidate)，其 content 含模型剛剛寫的便條。
    contents.append(response.candidates[0].content)

    function_response_parts: list[types.Part] = []
    for call in calls:
        args = dict(call.args or {})
        print(f"[工具呼叫 Tool Call] {call.name}({args})")

        result = dispatch(call.name, args)
        print("[工具結果 Tool Result]", result)

        # Part.from_function_response() 把本地結果包成函式回應 (Function Response)。
        # 也就是第二章提到的觀察結果 (Observation)。
        function_response_parts.append(
            types.Part.from_function_response(
                name=call.name,
                response={"result": result},
            )
        )

    # Gemini 官方範例用 user 角色承載 Function Response（工具訊息 Tool Message）。
    contents.append(types.Content(role="user", parts=function_response_parts))
else:
    # for...else：如果迴圈自然用完都沒 break，代表超過迭代上限 (Max Iterations)。
    print("Bot：已達握手次數上限，請簡化問題後再試。")
```

#### 3.3.3 可能的輸出

```text
使用者： 現在幾點？另外幫我算 70 公斤、175 公分的 BMI 並告訴我體位評估。
[工具呼叫 Tool Call] get_current_time({})
[工具結果 Tool Result] {'result': '2026-11-27T15:04:05.123456+08:00'}
[工具呼叫 Tool Call] calculate_bmi({'weight_kg': 70, 'height_cm': 175})
[工具結果 Tool Result] {'result': {'bmi': 22.86, 'category': '正常範圍 (Normal)', ...}}
Bot： 現在是 2026-11-27 15:04:05（本地時區）。你的 BMI 約 22.86，屬於正常範圍。
```

你的輸出會因時區、模型版本而不同；重點是兩次工具呼叫都被本地端確實執行，而且最終答案引用的是真實回傳值，不是模型猜出來的數字。

### 3.4 小結與練習（Summary & Exercise）

#### 3.4.1 小結

- 模型在玻璃罐（Glass Jar）裡：不能執行程式碼，也不能連網；工具呼叫（Tool Use / Function Calling）只是結構化輸出（Structured Outputs）。
- 工具宣告（Tool Declaration）用 JSON Schema 寫清楚名稱（Name）、功能描述（Description）、參數型別（Parameters）與必填欄位（Required Fields）。
- 兩階段握手（Two-Step Handshake）：先讓模型回傳呼叫指令，再由本地端執行並把觀察結果（Observation）塞回對話，最後請模型組織回答。
- 白名單（Allowlist）與迭代上限（Max Iterations）讓工具呼叫可控；不要直接 `eval()` 模型給的字串。

#### 3.4.2 練習

1. 把 `SYSTEM_INSTRUCTION` 改成「永遠不要呼叫工具」，觀察模型是否開始猜時間與 BMI，對照幻覺（Hallucination）的差異。
2. 在 `LOCAL_FUNCTIONS` 加入第三個函式（例如 `celsius_to_fahrenheit`），並補上對應的 Function Declaration，讓模型多一把工具。
3. 把 `MAX_HANDSHAKES` 設為 `1`，觀察當模型要求兩次工具呼叫時，程式會在第幾步停止——理解為什麼需要迭代上限（Max Iterations）。

---

## 第四章：自主大腦與控制迴圈 (The Agent Loop & ReAct Pattern)

> 本章任務：把前三章的零件裝上最後一顆螺絲，讓程式自己決定「現在該想、該做、還是該停」。

### 4.1 核心觀念：拼齊最後一塊拼圖

#### 4.1.1 系統演進公式（System Evolution Formula）

走到這裡，我們可以把整本書濃縮成一條公式：

```text
LLM API（Large Language Model API，大型語言模型應用程式介面；大腦 Brain）
+ Messages Array（訊息陣列；記憶 Memory）
+ Function Calling（工具呼叫；手腳 Hands and Feet）
+ Control Loop（自主控制迴圈；自主控制 Autonomous Control）
= AI Agent（Artificial Intelligence Agent，人工智慧代理）
```

前兩章解決的是「記憶」，第三章解決的是「行動」，但兩者都還是**由程式寫死順序**：第三章的程式知道要握手最多 3 次，卻不知道「先查時間、再算 BMI」這種任務依賴關係。第四章加入的 Control Loop（控制迴圈）把順序決定權交還給模型：每一輪由模型根據目前觀察（Observation）決定下一步，程式只負責執行與安全的邊界（Boundary）。

> 工程上的說法：我們把一次性函式呼叫（One-shot Call）升級成由編排器（Orchestrator）驅動的多輪協調（Multi-turn Coordination）。模型仍是無狀態（Stateless）的；所謂「自主」，其實是迴圈 + 完整重送歷史的效果。

#### 4.1.2 ReAct（Reasoning + Acting，推理與行動）：Thought ➔ Action ➔ Observation

ReAct（Reasoning + Acting，推理與行動）是一種提示詞模式（Prompt Pattern），不是 API 內建的欄位。它要求模型在每一步明確產生三件東西：

| 階段 | 英文原名 | 模型在做什麼 | 程式在做什麼 |
| --- | --- | --- | --- |
| 思考 | Thought（思考分析） | 解讀目標與目前觀察，決定還缺什麼資訊 | 記錄到執行軌跡（Execution Trace） |
| 行動 | Action（決定呼叫工具） | 輸出結構化輸出（Structured Outputs），指定函式與參數 | 對照白名單（Allowlist）並在本地執行 |
| 觀察 | Observation（觀察工具回傳結果） | 讀取真實結果，判斷是否足夠回答 | 把函式回應（Function Response）塞回訊息陣列 |

循環會一直重複，直到模型判斷「資訊夠了」而回傳純文字。複雜任務因此被自主拆解（Task Decomposition）成一連串小步驟：例如「距離年底還有幾天？」必須先知道今天，再把今天當成輸入去算天數——第二步的參數，來自第一步的 Observation。

> 在本書的實作中，Gemini 的函式呼叫回應不一定附帶文字。我們用 System Instruction（系統指令）要求模型先寫一行 `Thought:`；若模型沒給，程式會依工具名稱補一行替代軌跡，讓除錯（Debugging）仍然可讀。

#### 4.1.3 防護機制：終止條件（Stopping Criteria）與最大迭代次數（Max Iterations）

自主不等於放任。Control Loop（控制迴圈）如果沒有煞車，模型可能陷入無窮迴圈（Infinite Loop）：例如一直呼叫 `get_today_date()` 再問自己「現在知道了嗎？」，每一步都把更長的歷史重送一次，API 額度（API Quota）與費用就在幾十秒內燒光。

因此一定要有終止條件（Stopping Criteria）：

- **自然終止**：回應中沒有 `function_call`，代表模型回傳純文字最終答案 ➔ `break`。
- **硬性終止**：達到最大迭代次數（Max Iterations，例如 `max_steps = 5`）➔ 強制停止並回報任務未完成。
- **錯誤終止**：本地函式連續回傳錯誤（Error），或超過權杖預算（Token Budget）➔ 停止並保留已收集的 Observation。

把 `max_steps` 想成保險絲（Fuse）：它不是用來讓 Agent 變聰明，而是用來讓它在判斷失靈時仍然可控。

### 4.2 完整系統架構與迴圈流程圖（Control Loop / Orchestrator，編排器）

下圖清楚標出兩條分支路徑（Branch）：有 `function_call` 就繼續下一輪；回傳純文字就 `break`。

```text
                  +-----------------------------------+
                  | User Prompt (使用者提問)          |
                  +----------------+------------------+
                                   v
                  +-----------------------------------+
                  | Orchestrator (編排器)             |
                  | while step < max_steps:           |
                  +----------------+------------------+
                                   v
                  +-----------------------------------+
                  | LLM API + Messages + Tools        |
                  | (大腦 + 記憶 + 手腳)              |
                  +----------------+------------------+
                                   v
                     function_call 存在？
                    /                        \
                 Yes                          No
                  |                            |
                  v                            v
+--------------------------------+   +--------------------------------+
| Thought （思考分析）           |   | Final Answer（最終回答）       |
| Action  （決定呼叫工具）       |   | 回傳純文字 (Plain Text)        |
| 本地端執行函式 (Local Exec)    |   | break 跳出迴圈                 |
+--------------------------------+   +--------------------------------+
                  |                            |
                  v                            v
+--------------------------------+   +--------------------------------+
| Observation （觀察結果）       |   | 印出答案，結束 (Done)          |
| 塞回訊息陣列 (Messages Array)  |   +--------------------------------+
| 進入下一輪 (Next Step) --------+
+--------------------------------+
                  |
                  v
        step == max_steps ?
           Yes -> 強制停止 (Stopping Criteria)
```

請注意 `Next Step` 那條線：它回到最上面的 LLM API，但帶著剛剛新增的 Observation。這就是 Agent 與第三章「固定兩次握手」最根本的差異——迴圈次數由任務決定，而不是由程式設計師寫死。

### 4.3 實作：純 Python 完整版 MVP Agent（Minimum Viable Product，最小可行產品）

#### 4.3.1 執行方式

延續相同環境，把下方程式碼存成 `mvp_agent.py`：

```powershell
$env:GEMINI_API_KEY = "你的 API 金鑰"
py mvp_agent.py
```

任務情境是「距離 2026-12-25 還有幾天？」。Agent 必須先呼叫 `get_today_date()` 取得真實今天日期，再把該日期當作 `start_date` 呼叫 `calculate_days_between()`——剛好需要連續串接兩個工具。

#### 4.3.2 程式碼

```python
# -*- coding: utf-8 -*-
"""
MVP Agent (Minimum Viable Product，最小可行產品)
- LLM API（大腦）+ Messages Array（記憶）+ Function Calling（手腳）+ Control Loop（控制迴圈）。
- 兩個本地工具：get_today_date()、calculate_days_between()。
- run_agent() 以 max_steps 做為終止條件 (Stopping Criteria)，並印出執行軌跡 (Execution Trace)。
- 完全不用 LangChain 等框架 (Framework)；協調邏輯由本程式自己撰寫。
"""
import os
from datetime import date

from google import genai
from google.genai import types

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
USER_PROMPT = "距離 2026-12-25 還有幾天？請用繁體中文回答。"

SYSTEM_INSTRUCTION = (
    "你是一位嚴謹的 Agent。必須遵守以下規則：\n"
    "1. 每一步先輸出一行 Thought: 簡述你的分析，再決定行動。\n"
    "2. 需要日期或天數時，必須呼叫工具，絕對不要憑記憶猜測。\n"
    "3. 要算『距離某日還有幾天』時，先呼叫 get_today_date()，"
    "再把回傳的 today 當作 start_date 呼叫 calculate_days_between()。\n"
    "4. 當 Observation 已足以回答時，直接輸出最終答案，不要再呼叫工具。"
)


def get_today_date() -> dict:
    """取得今天日期，格式為 ISO 8601 的 YYYY-MM-DD。"""
    # date.today().isoformat() 回傳 "2026-11-27" 這種固定格式 (Fixed Format)。
    return {"today": date.today().isoformat()}


def calculate_days_between(start_date: str, end_date: str) -> dict:
    """計算兩個日期相差天數；回傳有方向 (Direction) 的結果字典。"""
    try:
        # fromisoformat() 只接受 YYYY-MM-DD；格式錯會拋出值錯誤 (ValueError)。
        start = date.fromisoformat(start_date)
        end = date.fromisoformat(end_date)
    except (ValueError, TypeError) as exc:
        return {"error": f"日期格式錯誤 (Date Format Error): {exc}；請使用 YYYY-MM-DD。"}

    days = (end - start).days
    return {
        "start_date": start_date,
        "end_date": end_date,
        "days": days,
        "direction": "之後" if days >= 0 else "之前",
    }


# 白名單 (Allowlist)：模型只能呼叫這兩個函式，避免任意程式碼執行 (Arbitrary Code Execution)。
LOCAL_FUNCTIONS = {
    "get_today_date": get_today_date,
    "calculate_days_between": calculate_days_between,
}


def dispatch(name: str, args: dict) -> dict:
    """依名稱派遣 (Dispatch) 到本地函式，並做例外處理 (Exception Handling)。"""
    func = LOCAL_FUNCTIONS.get(name)
    if func is None:
        return {"error": f"未知函式 (Unknown Function): {name}"}
    try:
        return func(**args)
    except TypeError as exc:
        return {"error": f"參數錯誤 (Argument Error): {exc}"}


def date_declaration() -> types.FunctionDeclaration:
    """get_today_date 的工具宣告 (Function Declaration)：無參數。"""
    return types.FunctionDeclaration(
        name="get_today_date",
        description="取得本地系統今天的日期，格式 YYYY-MM-DD。需要知道今天時使用。",
        parameters_json_schema={"type": "object", "properties": {}, "required": []},
    )


def days_declaration() -> types.FunctionDeclaration:
    """calculate_days_between 的工具宣告，內含 JSON Schema（JSON 結構描述）。"""
    return types.FunctionDeclaration(
        name="calculate_days_between",
        description=(
            "計算 start_date 到 end_date 相差的天數。"
            "當已知今天日期並要推算距離目標日尚有幾天時使用。"
        ),
        parameters_json_schema={
            "type": "object",
            "properties": {
                "start_date": {
                    "type": "string",
                    "description": "起始日期，格式 YYYY-MM-DD。通常來自 get_today_date 的 today。",
                },
                "end_date": {
                    "type": "string",
                    "description": "目標日期，格式 YYYY-MM-DD，來自使用者提問。",
                },
            },
            "required": ["start_date", "end_date"],
        },
    )


def run_agent(user_prompt: str, max_steps: int = 5) -> str:
    """
    Agent 核心控制迴圈 (Control Loop / Orchestrator)。
    型別提示 (Type Hint): str, int -> str。
    """
    contents: list[types.Content] = [
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=user_prompt)],
        )
    ]

    final_answer = ""
    step = 0
    hit_limit = True

    # while 控制迴圈 (while Control Loop)：每一步都重新呼叫 LLM，直到自然終止或超限。
    while step < max_steps:
        step += 1
        print(f"\n--- Step {step}/{max_steps} ---")

        response = client.models.generate_content(
            model=MODEL,
            contents=contents,
            config=config,
        )

        # Thought（思考分析）：模型若輸出文字就印出來；沒有則依工具呼叫補一行替代軌跡。
        thought = (response.text or "").strip()
        calls = response.function_calls or []

        if not calls:
            # 終止條件 (Stopping Criteria) #1：沒有 function_call，代表回傳純文字最終答案。
            print("[Thought 思考]", thought or "資訊已足夠，準備回答。")
            print("[Action 行動] 無；回傳純文字 (Plain Text)")
            final_answer = thought or (response.text or "")
            print("[Final 最終回答]", final_answer)
            hit_limit = False
            break  # 跳出 while 迴圈，不再呼叫 API。

        print("[Thought 思考]", thought or f"我需要呼叫 {calls[0].name} 來取得必要資訊。")

        # 先把模型的 functionCall 訊息放回陣列，維持完整對話 (Conversation History)。
        contents.append(response.candidates[0].content)

        function_response_parts: list[types.Part] = []
        for call in calls:
            args = dict(call.args or {})

            # Action（決定呼叫工具）：模型只給指令，本地端才真的執行。
            print("[Action 行動]", f"{call.name}({args})")

            result = dispatch(call.name, args)

            # Observation（觀察工具回傳結果）：真實數據，之後要塞回對話。
            print("[Observation 觀察]", result)
            function_response_parts.append(
                types.Part.from_function_response(
                    name=call.name,
                    response={"result": result},
                )
            )

        contents.append(types.Content(role="user", parts=function_response_parts))
        # 回到 while 的下一輪；下一輪的 LLM 會看到剛剛的 Observation。

    if hit_limit:
        # 終止條件 (Stopping Criteria) #2：硬性停止，避免無窮迴圈 (Infinite Loop) 燒光額度。
        final_answer = "已達最大迭代次數，任務未完成；請縮小問題範圍後再試。"
        print("[Stop 停止]", final_answer)

    return final_answer


api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    raise SystemExit("請先設定環境變數 (Environment Variable) GEMINI_API_KEY。")

client = genai.Client(api_key=api_key)

tool = types.Tool(function_declarations=[date_declaration(), days_declaration()])
config = types.GenerateContentConfig(
    system_instruction=SYSTEM_INSTRUCTION,
    tools=[tool],
)

answer = run_agent(USER_PROMPT, max_steps=5)
print("\n===== 程式回傳值 =====")
print(answer)
```

#### 4.3.3 可能的執行軌跡（Execution Trace）

```text
--- Step 1/5 ---
[Thought 思考] 我需要先知道今天的日期，才能計算距離目標日還有幾天。
[Action 行動] get_today_date({})
[Observation 觀察] {'result': {'today': '2026-11-27'}}

--- Step 2/5 ---
[Thought 思考] 今天日期是 2026-11-27，接著用它當 start_date 計算天數。
[Action 行動] calculate_days_between({'start_date': '2026-11-27', 'end_date': '2026-12-25'})
[Observation 觀察] {'result': {'days': 28, 'direction': '之後', ...}}

--- Step 3/5 ---
[Thought 思考] 已取得 28 天，資訊足夠，可以直接回答。
[Action 行動] 無；回傳純文字 (Plain Text)
[Final 最終回答] 距離 2026-12-25 還有 28 天。
```

日期會隨你執行的那天改變，所以天數不同是正常的。重要的是軌跡呈現了 ReAct（Reasoning + Acting，推理與行動）的依賴關係：第二個工具的參數，來自第一個工具的 Observation。

### 4.4 小結與練習（Summary & Exercise）

#### 4.4.1 小結

- AI Agent = LLM API（大腦）+ Messages Array（記憶）+ Function Calling（手腳）+ Control Loop（自主控制迴圈）。
- ReAct（Reasoning + Acting）把決策拆成 Thought ➔ Action ➔ Observation，直到資訊足夠才停止。
- 終止條件（Stopping Criteria）至少有兩種：純文字回傳的自然終止，以及最大迭代次數（Max Iterations）的硬性終止。
- 執行軌跡（Execution Trace）不是裝飾；它是你理解、除錯與優化 Agent 的主要證據。

#### 4.4.2 練習

1. 把 `max_steps` 改成 `1`，觀察程式在哪一步被強制停止，體會保險絲（Fuse）的作用。
2. 新增第三個工具 `add_days(start_date: str, days: int)`，並修改 System Instruction，讓 Agent 能回答「從今天算起 45 天後是幾號？」。
3. 在 `run_agent()` 裡統計每一步的 `len(contents)`，畫出訊息陣列（Messages Array）的成長曲線，複習第二章的資料膨脹（Payload Growth）。

---

## 全書結語 (Conclusion)

從第一章那個連「我叫小明」都記不住的金魚腦，到第四章會自己查日期、自己算天數、再依 Observation 組織答案的 Agent，我們其實只做了一件事：**把脈絡的所有權（Ownership）從伺服器手上拿回 Python 程式**。模型沒有突然變聰明；是我們學會了把狀態（State）、工具（Tools）與時間（Time）一起打包進每一次請求。

框架（Framework）能幫你省幾行程式，但不能替你理解為什麼要重送歷史、為什麼工具結果要塞回陣列、為什麼迴圈一定要有煞車。現在你已經從 API、記憶、工具、控制迴圈一層層親手建過一遍：下次任何框架出錯，你都能直接拆到該看的那一層。這，就是從 LLM API 到 AI Agent 的真正底氣。
