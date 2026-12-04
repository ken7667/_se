# 用 Lean 4 + minilib 學「數學證明」

> **一句話總結：** 在 Lean 裡，一個定理就是一個「型別（type）」，
> 一份證明就是該型別的一個「程式（term）」。Lean 的核心（kernel）
> 逐步檢查這個程式是否真的具有那個型別；檢查通過，定理就證明完畢。

這份作業用 Lean 4 和教學用的迷你數學庫 [minilib](https://github.com/ccc-lean/lean-minilib)，
自己寫了 **36 個定理**，並用 `#print axioms` 對每一個定理做「公理稽核」，
看看每段證明到底建立在什麼假設之上。所有結果都在這台機器上實際跑過。

- Lean：`leanprover/lean4:v4.36.0`
- minilib：`v1.165.0`，commit `39d265d`
- 建置：`lake build` 成功，`#print axioms` 輸出見 [`my_proofs/axioms_output.txt`](my_proofs/axioms_output.txt)

---

## 1. 專案結構

```
w13/
├── README.md                 ← 你正在讀的這份說明
├── lean-minilib/             ← 從 GitHub clone 下來的 minilib（已 lake build）
└── my_proofs/                ← 我自己寫的證明專案
    ├── lean-toolchain        ← 鎖定 Lean v4.36.0
    ├── lakefile.toml         ← 把 minilib 當成路徑依賴
    ├── Proofs.lean           ← 彙總檔
    ├── Proofs/
    │   ├── Implication.lean  ← 蘊含 →（6 個）
    │   ├── Connectives.lean  ← ∧ ∨ ¬ ↔（8 個）
    │   ├── Classical.lean    ← False、矛盾、排中律（7 個）
    │   ├── Quantifiers.lean  ← ∀ ∃（7 個）
    │   ├── Induction.lean    ← 自然數歸納（3 個）
    │   └── NumberTheory.lean ← 重用 minilib 的數論定理（5 個）
    ├── Axioms.lean           ← 對每個定理跑 #print axioms
    └── axioms_output.txt     ← 上面那支程式跑出來的實際結果
```

`my_proofs` 並不把 minilib 複製進來，而是在 `lakefile.toml` 用路徑依賴引用，
所以「我的證明」和「別人的函式庫」壁壘分明：

```toml
[[require]]
name = "minilib"
path = "../lean-minilib"
```

---

## 2. Lean 到底在「證明」什麼？

答案是 **Curry–Howard 對應**：*命題就是型別，證明就是該型別的程式*。

| 邏輯寫法 | Lean 眼中的樣子 |
|---|---|
| `p → q`（若 p 則 q） | 一個函式：給你一個 `p` 的證明，回你一個 `q` 的證明 |
| `p ∧ q`（p 且 q） | 一個「配對」：同時有 `p` 的證明和 `q` 的證明 |
| `p ∨ q`（p 或 q） | 兩邊其中一邊的證明，加上「是哪一邊」的標籤 |
| `¬ p`（非 p） | 其實是 `p → False`：給你 `p` 的證明，就產生矛盾 |
| `p ↔ q` | 一對函式，一個往左、一個往右 |
| `∀ x, P x` | 一個函式：給任何 `x`，回你一個 `P x` 的證明 |
| `∃ x, P x` | 一個配對：一個見證 `x`，加上 `P x` 的證明 |

所以 `theorem foo : T := t` 的意思只是「值 `t` 的型別是 `T`」。
若 Lean 接受它，定理就成立。

最有說服力的是把證明「印出來」看它真正的長相。例如我證的 `modus_ponens`
（肯定前件：有 `p → q` 又有 `p`，就得到 `q`），用 `#print` 印出：

```lean
theorem MyProofs.modus_ponens : ∀ (p q : Prop), (p → q) → p → q :=
fun p q h hp => h hp
```

整個證明就是一個函式 `fun ... => h hp`：拿到 `h : p → q` 和 `hp : p`，
把 `hp` 丟進 `h`，得到 `h hp : q`。**證明真的就是程式。**

我寫的 tactic（`intro`、`apply`、`exact`、`cases`、`induction`……）不是額外的邏輯，
它們只是「幫我把上面那種程式寫出來」的助手。等到 tactic 區塊結束，
Lean 會把整份 proof term 重新交給 kernel 從頭檢查一遍。

---

## 3. 我的證明，一個檔案一個檔案看

全部都在 `namespace MyProofs` 裡。以下挑重點說明，完整程式碼在 `my_proofs/Proofs/`。

### 3.1 蘊含 `→`（`Implication.lean`，6 個）

```lean
theorem modus_ponens (p q : Prop) (h : p → q) (hp : p) : q := by
  apply h      -- 目標從 q 變成「證明 p」
  exact hp
```

- `imp_self`：`p → p`，就是恆等函式 `fun hp => hp`。
- `modus_ponens`：`apply h` 把目標 `q` 換成 `p`，因為只要證出 `p`，`h` 就給出 `q`。
- `chain`：`p → q` 與 `q → r` 得 `p → r`（往回推：要 `r` 先要 `q`，要 `q` 先要 `p`）。
- `chain_minilib`：同樣的事，但直接重用 minilib 的 `Minilib.imp_trans`，不重證。

這 6 個定理 **完全不依賴任何公理**。

### 3.2 連結詞 `∧ ∨ ¬ ↔`（`Connectives.lean`，8 個）

```lean
theorem and_swap (p q : Prop) (h : p ∧ q) : q ∧ p := by
  rcases h with ⟨hp, hq⟩   -- 把「配對」拆成兩半
  exact ⟨hq, hp⟩           -- 再組一個反過來的配對

theorem or_swap (p q : Prop) (h : p ∨ q) : q ∨ p := by
  cases h with
  | inl hp => exact Or.inr hp   -- 左邊就放到右邊
  | inr hq => exact Or.inl hq   -- 右邊就放到左邊
```

- `and_swap` / `or_swap`：`∧` 和 `∨` 的交換律。`∧` 拆配對、`∨` 分情況。
- `and_comm_iff` / `or_comm_iff`：把同一件事寫成 `↔`，用 `constructor` 每邊各證一次。
- `and_or_distrib`：`p ∧ (q ∨ r) ↔ (p ∧ q) ∨ (p ∧ r)`，只要情況分析，**不需要排中律**。
- `not_or_iff`：德摩根律 `¬(p ∨ q) ↔ ¬p ∧ ¬q`，直覺主義即可證。

這 8 個定理 **完全不依賴任何公理**。

### 3.3 `False`、矛盾與經典邏輯（`Classical.lean`，7 個）

```lean
theorem from_false (p : Prop) (h : False) : p := by
  exfalso      -- 任何目標都可以換成「證明 False」
  exact h

theorem not_and_to_or (p q : Prop) (h : ¬ (p ∧ q)) : ¬ p ∨ ¬ q := by
  cases Minilib.em p with      -- 這裡用到排中律！
  | inl hp  => exact Or.inr (fun hq => h ⟨hp, hq⟩)
  | inr hnp => exact Or.inl hnp
```

- `from_false`：從 `False` 可以推出萬物。`exfalso` 把目標換成 `False`。
- `both_ways`：同時有 `p` 和 `¬p` 就矛盾，`contradiction` 自己找出衝突。
- `contra`：逆否命題，不需要排中律。
- `dne'`：雙重否定消去 `¬¬p → p`，重用 minilib 的 `Minilib.dne`。
- `not_and_to_or`、`peirce`、`excluded_middle`：**需要排中律**。

這一組正好把「建構主義 vs 經典邏輯」的界線畫出來：
`from_false`、`both_ways`、`contra` 不需要排中律；其餘 4 個會多依賴 `Minilib.em`。

### 3.4 量詞 `∀ ∃`（`Quantifiers.lean`，7 個）

```lean
theorem exists_square_four : ∃ n : Nat, n * n = 4 := by
  exact ⟨2, by decide⟩   -- 見證取 2，再用 decide 算出 2*2=4

theorem forall_exists_bigger : ∀ n : Nat, ∃ m, m > n := by
  intro n
  exact ⟨n + 1, Nat.lt_succ_self n⟩

theorem not_exists_biggest : ¬ ∃ m : Nat, ∀ n, m > n := by
  intro h
  obtain ⟨m, hm⟩ := h
  exact Nat.lt_irrefl m (hm m)   -- 取 n = m 就矛盾
```

- `add_zero_all`：`∀ n, n + 0 = n`，直接 `rfl`。
- `exists_square_four`：要證 `∃`，就交出見證 `2`，再證 `2 * 2 = 4`。
- `exists_weaken`：`obtain` 把 `∃` 假設拆成「見證 + 證明」。
- `forall_exists_bigger` vs `not_exists_biggest`：說明 `∀∃` 和 `∃∀` 意思完全不同。
- `counterexample`：`¬∀` 推出 `∃¬`，這方向 **需要排中律**。

除了 `counterexample`，其餘 6 個 **完全不依賴任何公理**。

### 3.5 自然數歸納（`Induction.lean`，3 個）

```lean
theorem zero_add' (n : Nat) : 0 + n = n := by
  induction n with
  | zero => rfl
  | succ k ih => rw [Nat.add_succ, ih]
```

`0 + n = n` 看起來「理所當然」，但 `+` 是對**第二個**參數遞迴定義的，
所以 `n + 0 = n` 是 `rfl`，`0 + n = n` 卻必須歸納。`#print` 顯示這份證明
最後就是 `Nat.recAux`（自然數的遞迴原理）——**歸納就是遞迴**。

另外 `double_eq`、`double_double` 證明自訂加倍函式的性質，
用 `omega` 收尾算術。這三個定理除了標準的 `propext`、`Quot.sound` 外，
不依賴任何額外公理。

### 3.6 重用 minilib 的數論（`NumberTheory.lean`，5 個）

```lean
theorem primes_unbounded (n : Nat) : ∃ p, n < p ∧ Prime p :=
  Minilib.NumberTheory.exists_prime_gt n
```

- `two_is_prime`：`2` 是質數。
- `primes_unbounded`：質數無上限（Euclid 的證法）。
- `bezout_demo`：Bézout 恆等式。
- `euclid_lemma_reuse`：Euclid 引理（質數整除乘積 ⇒ 整除某因數）。
- `prime_gt_hundred`：把「質數無上限」用在 100 上。

這一層刻意**不重證**，而是站在 minilib 已證好的定理上，
展示「證明可以像程式一樣被重複使用」。

---

## 4. 為什麼這樣就算「證明完畢」？

這是這份作業最核心的問題。答案由四件事共同構成：

### (1) 命題是型別，證明是項

有了 Curry–Howard，`theorem T := t` 就只是「`t` 的型別是 `T`」。
Lean 不靠「看起來很有道理」，它靠**型別檢查**。上面 `modus_ponens`
被印出來就是 `fun p q h hp => h hp`，每一段都能對到推論規則。

### (2) 小核心（kernel）重新檢查整份 proof term

Lean 的可信基礎很小：不管你 tactic 寫得多花俏，最後真正被相信的，
是一個**逐步型別檢查器**。它會把整個 proof term 從頭到尾驗一次。
所以一個有 bug 的 tactic 最多只能「證不出來」，**不可能偷偷證出假定理**。
tactic 只是幫你把 term 寫出來的工具，不是額外的公理。

### (3) 沒有 `sorry`

`sorry` 是 Lean 的「佔位符」，會讓 Lean 假裝某個洞已經補好。
我在 `my_proofs/` 全目錄搜尋 `sorry`，結果是**一個都沒有**。
如果用了 `sorry`，`#print axioms` 也會列出 `sorryAx`；我的 36 個定理都沒出現。

### (4) `#print axioms` 稽核所有依賴

這是「誠實」的關鍵。Lean 能告訴你每個定理**最終依賴哪些公理**。
我對 36 個定理全部跑了 `#print axioms`，結果分類如下（數字來自實際輸出）：

| 依賴的公理 | 定理數 | 代表定理 |
|---|---:|---|
| **完全不依賴任何公理** | **24** | `imp_self`、`and_swap`、`not_or_iff`、`zero_add'`、`exists_weaken`… |
| 只依賴 `Minilib.em`（排中律） | 5 | `dne'`、`not_and_to_or`、`peirce`、`excluded_middle`、`counterexample` |
| `propext`、`Quot.sound`（Lean 標準公理） | 4 | `double_eq`、`two_is_prime`、`euclid_lemma_reuse`… |
| `propext`、`Minilib.em`、`Quot.sound` | 2 | `primes_unbounded`、`prime_gt_hundred` |
| `propext`、`Classical.choice`、`Quot.sound` | 1 | `bezout_demo` |

原始輸出（節錄）：

```
'MyProofs.imp_self' does not depend on any axioms
'MyProofs.and_or_distrib' does not depend on any axioms
'MyProofs.dne'' depends on axioms: [Minilib.em]
'MyProofs.peirce' depends on axioms: [Minilib.em]
'MyProofs.zero_add'' does not depend on any axioms
'MyProofs.double_eq' depends on axioms: [propext, Quot.sound]
'MyProofs.bezout_demo' depends on axioms: [propext, Classical.choice, Quot.sound]
```

這裡要誠實區分：

- `propext`、`Classical.choice`、`Quot.sound` 是 **Lean 內建的標準公理**，幾乎所有 Lean 專案都會用到。
- `Minilib.em` **不是**標準公理，而是 minilib 自己宣告的排中律：
  `axiom em (p : Prop) : p ∨ ¬ p`。所以那 5 個定理其實是
  「**在假設排中律成立的前提下**已證」。這對經典命題來說是正確且預期的，
  但它確實比「什麼都不假設」多了一點東西。

把這四點合起來：**命題被形式化成型別、證明被寫成型別正確的程式、
kernel 檢查通過、沒有 `sorry`、且所有公理都被列出來**——
這就是 Lean 意義下的「證明完畢」。它不是「老師覺得對」，
而是「機器在明確的假設下，逐步驗證了每一步」。

---

## 5. 幾個真正讓我「看懂」的觀察

1. **`∧` 是配對、`∨` 是標籤聯合**：`rcases`/`cases` 之所以能拆開它們，
   是因為拆的就是資料結構本身。
2. **`¬p` 不是神秘運算子，而是 `p → False`**：所以 `intro hp` 可以直接用在 `¬p` 的目標上。
3. **`∀` 是函式、`∃` 是配對**：`intro` 對 `∀` 就像函式收參數；`⟨見證, 證明⟩` 就是造 `∃`。
4. **歸納就是遞迴**：`induction` 最後長成 `Nat.rec`，證明和程式是同一回事。
5. **經典與建構的分界是「排中律」**：有沒有 `em`，決定了哪些定理證得出來。
   這也是為什麼 `#print axioms` 值得一看再看。

---

## 6. Lean 不保證什麼（重要）

Lean 很強，但它保證的是「**你寫的那個命題**被證明」，不是「你心裡想的那個命題」。

- **命題寫錯，證明就白搭。** 如果把定理寫得比原意弱，Lean 會開心地給你一個
  「正確但沒用」的證明。上面的 `0 + n = n` 就是小例子：很容易誤以為它和
  `n + 0 = n` 一樣自動。
- **公理是被相信的，不是被證明的。** 如果某條公理本身不一致，什麼都能證。
  所以看懂 `#print axioms`（尤其是 `Minilib.em`）很重要。
- **kernel 和工具鏈也是軟體。** kernel 很小、經過仔細審查，但仍然是我在信任它。
- **我只證了 36 個小定理。** 我用了 minilib 的定理，但沒有重新驗證 minilib 本身。

---

## 7. 如何重現

若機器上還沒有 Lean，先安裝 [elan](https://lean-lang.org/install/manual/)；本機是 Lean 4.36.0。
`my_proofs/lean-toolchain` 會讓 elan 自動抓對的版本。

```powershell
# 1. 建置 minilib（在 lean-minilib/ 內）
cd lean-minilib
lake build

# 2. 建置我的證明（在 my_proofs/ 內）
cd ..\my_proofs
lake build

# 3. 公理稽核
lake env lean Axioms.lean
```

`lake build` 若印出 `Build completed successfully`，代表 36 個定理全部通過 kernel 檢查。

---

## 8. 參考

- minilib：<https://github.com/ccc-lean/lean-minilib>
- 用 Lean 學 AI 數學證明：<https://cccbook.github.io/cccbook2026/電腦/數學/用Lean學AI數學證明/>
- 用 Lean 學數學：<https://cccbook.github.io/cccbook2026/電腦/數學/用Lean學數學/>
- 其他相關參考資料
