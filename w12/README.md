# 從 LLM API 到 AI Agent 的系統建構指南

> 一句話定位：這不是一本「呼叫框架」的書，而是一本「拆掉框架、自己接線」的書。

## 核心目標

這本技術電子書的目標，是帶你**不依賴 LangChain 等現成框架（Framework）**，只用 Python（Python 程式語言）標準庫與官方 SDK（Software Development Kit，軟體開發工具包），從零建構出一個真正理解自己每一步在做什麼的 AI Agent（Artificial Intelligence Agent，人工智慧代理）。

我們會從最底層的 LLM（Large Language Model，大型語言模型）API（Application Programming Interface，應用程式介面）呼叫開始，一層一層加上你自己的程式碼：先接受「模型沒有記憶」這件事，再自己幫它保存對話；先讓它只會回答，再讓它會呼叫函式；最後用一個迴圈把思考、行動、觀察串起來。

當你讀完，你應該能回答三個問題：

1. 一次 API 呼叫到底傳了什麼？提示詞（Prompt）、系統指令（System Instruction）與權杖（Token）各扮演什麼角色？
2. 為什麼「記憶」不是模型送的，而是你的程式送的？
3. 為什麼 Tool Use（工具使用）加上迴圈，就會從「聊天機器人」變成 Agent？

> 寫作進度：第一至第四章與「全書結語」皆已完成，全書正文收錄於 `book.md`。

## 學習路徑圖（Architecture Evolution）

下圖由左到右、由上到下，讀起來就是四章的演進。圖中的 HTTP（Hypertext Transfer Protocol，超文字傳輸協定）與 JSON（JavaScript Object Notation，輕量資料交換格式）是每一章都會出現的資料格式（Data Format）。

```text
[Ch1] Stateless API Call  每次呼叫都是全新開始
      Local Python --HTTP JSON--> LLM Server --HTTP JSON--> Local Python
      Memory = 0

        |  加入訊息陣列 messages[] 與對話歷史 (Conversation History)
        v
[Ch2] Conversation Memory & Context Management
      Local Python + messages[] --JSON--> LLM Server --JSON--> Local Python
      Memory = 你的程式記得；模型本身仍然無狀態
      注意：Context Window（上下文窗口）會限制能放多少 Token（權杖）

        |  加入工具宣告 (Tool Declaration) 與函式回應 (Function Response)
        v
[Ch3] Tool Use / Function Calling
      LLM --function_call--> Python 執行函式 --function_response--> LLM
      模型決定「做什麼」；Python 負責「真的做」

        |  包成 while 迴圈 (while Loop) + 終止條件 (Stopping Criteria)
        v
[Ch4] The Agent Loop & ReAct Pattern
      while step < max_steps:
          Thought（思考分析） -> Action（行動） -> Observation（觀察結果） -> ...
      Memory + Tool + Loop = AI Agent
```

建議讀法：**先跑第一章的實驗，親眼看到「金魚腦」**，再帶著這個痛點進入第二章。你會發現第二章其實只是在自動化你當初手動做的那件事——把上一句話重新放進請求裡。

## 全書完整目錄

### 第一章：無狀態的 API 呼叫 (Stateless API Call)

- 1.1 核心觀念：把 API 想成一個純函數（Pure Function）
  - 1.1.1 沒有隱藏狀態的 f(prompt)
  - 1.1.2 你必須自己送出的三樣東西
  - 1.1.3 為什麼故意設計成無狀態？
- 1.2 資料流向圖（Data Flow Diagram）
- 1.3 實作：金魚腦實驗（Goldfish Memory Experiment）
  - 1.3.1 執行前準備
  - 1.3.2 可執行程式碼
  - 1.3.3 預期結果與判讀
- 1.4 常見誤解與除錯（Misconception & Debugging）
- 1.5 小結與練習（Summary & Exercise）
  - 小結
  - 練習

### 第二章：賦予記憶與上下文管理 (Conversation Memory & Context Management)

- 2.1 核心觀念：AI 記憶（AI Memory）的真相、角色權限（Role Permissions）與對話歷史（Conversation History）
  - 2.1.1 模型仍然無狀態，記憶在你的 Python 端
  - 2.1.2 角色權限 (Role Permissions)
  - 2.1.3 對話歷史就是你的狀態容器
- 2.2 手動實作記憶模組（Memory Module）：資料流向與膨脹（Payload Growth）
  - 2.2.1 資料流向圖 (Data Flow Diagram)
  - 2.2.2 為什麼記憶會變貴、變慢、報錯
- 2.3 上下文窗口（Context Window）與權杖上限（Token Limit）
- 2.4 記憶管理策略（Memory Management Strategy）：滑動視窗（Sliding Window）與其他取捨
  - 2.4.1 滑動視窗 (Sliding Window)
  - 2.4.2 其他策略簡述
- 2.5 練習：有短期記憶的終端機聊天機器人（Terminal Chatbot）
  - 2.5.1 執行方式
  - 2.5.2 程式碼
  - 2.5.3 小結
  - 2.5.4 練習

### 第三章：長出手腳與工具呼叫 (Tool Use / Function Calling)

- 3.1 核心觀念：打破玻璃罐（Glass Jar）、工具宣告（Tool Declaration）與回傳機制
  - 3.1.1 玻璃罐裡的模型，與結構化輸出（Structured Outputs）
  - 3.1.2 工具說明書：介面描述檔（JSON Schema / Tool Declaration）
  - 3.1.3 結果回傳：觀察結果（Observation）/ 函式回應（Function Response）
- 3.2 完整資料流向圖：兩階段握手（Two-Step Handshake）
- 3.3 實作：時間與 BMI（Body Mass Index，身體質量指數）工具（Time & BMI Tools）
  - 3.3.1 執行方式
  - 3.3.2 程式碼
  - 3.3.3 可能的輸出
- 3.4 小結與練習（Summary & Exercise）
  - 3.4.1 小結
  - 3.4.2 練習

### 第四章：自主大腦與控制迴圈 (The Agent Loop & ReAct Pattern)

- 4.1 核心觀念：拼齊最後一塊拼圖
  - 4.1.1 系統演進公式（System Evolution Formula）
  - 4.1.2 ReAct（Reasoning + Acting，推理與行動）：Thought ➔ Action ➔ Observation
  - 4.1.3 防護機制：終止條件（Stopping Criteria）與最大迭代次數（Max Iterations）
- 4.2 完整系統架構與迴圈流程圖（Control Loop / Orchestrator，編排器）
- 4.3 實作：純 Python 完整版 MVP Agent（Minimum Viable Product，最小可行產品）
  - 4.3.1 執行方式
  - 4.3.2 程式碼
  - 4.3.3 可能的執行軌跡（Execution Trace）
- 4.4 小結與練習（Summary & Exercise）
  - 4.4.1 小結
  - 4.4.2 練習

### 全書結語 (Conclusion)

## 你需要的準備

- Python 3.10 以上與終端機（Terminal）
- 一個 Google Gemini API 金鑰（API Key），放在環境變數（Environment Variable）`GEMINI_API_KEY`
- 範例程式預設使用 `gemini-3.8-flash`；可用選用環境變數 `GEMINI_MODEL` 覆蓋
- 基本了解 HTTP 請求方法（HTTP Method，例如 `POST`）與 JSON 物件（JSON Object）

全書正文請見 [`book.md`](./book.md)。
