/-
# Proofs.Implication

命題邏輯的蘊含（`→`）。
`p → q` 在 Lean 裡就是「給我一個 `p` 的證明，我回你一個 `q` 的證明」的函式。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

/-- 任何命題都蘊含自己。等同恆等函式 `fun hp => hp`。 -/
theorem imp_self (p : Prop) : p → p := by
  intro hp
  exact hp

/-- 肯定前件（modus ponens）：有 `p → q` 又有 `p`，就得到 `q`。 -/
theorem modus_ponens (p q : Prop) (h : p → q) (hp : p) : q := by
  apply h
  exact hp

/-- 蘊含的遞移律：`p → q` 與 `q → r` 得 `p → r`。 -/
theorem chain (p q r : Prop) (h1 : p → q) (h2 : q → r) : p → r := by
  intro hp
  exact h2 (h1 hp)

/-- 交換兩個參數的順序。 -/
theorem swap_args (p q r : Prop) (h : p → q → r) : q → p → r := by
  intro hq hp
  exact h hp hq

/-- 把「`p ∧ q` 推得 `r`」改寫成「`p` 推得 `q` 推得 `r`」（curry）。 -/
theorem curry (p q r : Prop) (h : p ∧ q → r) : p → q → r := by
  intro hp hq
  exact h ⟨hp, hq⟩

/-- 直接重用 minilib 已證好的 `imp_trans`，不必重證。 -/
theorem chain_minilib (p q r : Prop) (h1 : p → q) (h2 : q → r) : p → r :=
  Minilib.imp_trans h1 h2

end MyProofs
