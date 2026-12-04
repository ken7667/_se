/-
# Proofs.Quantifiers

量詞 `∀`（對所有）與 `∃`（存在）。
`∀ x, P x` 是一個函式；`∃ x, P x` 是一個「見證 `x` 加上 `P x` 的證明」。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

universe u

/-- 對所有自然數 `n`，`n + 0 = n`。`n + 0` 直接計算就等於 `n`。 -/
theorem add_zero_all : ∀ n : Nat, n + 0 = n := by
  intro n
  rfl

/-- 存在某個數平方為 4：見證取 `2`，再用 `decide` 計算 `2 * 2 = 4`。 -/
theorem exists_square_four : ∃ n : Nat, n * n = 4 := by
  exact ⟨2, by decide⟩

/-- 若每個 `P` 都是 `Q`，且存在 `P`，則存在 `Q`。 -/
theorem exists_weaken {α : Type u} (P Q : α → Prop)
    (hpq : ∀ x, P x → Q x) (h : ∃ x, P x) : ∃ x, Q x := by
  obtain ⟨x, hx⟩ := h
  exact ⟨x, hpq x hx⟩

/-- 每個自然數都有更大的自然數：見證 `n + 1`。 -/
theorem forall_exists_bigger : ∀ n : Nat, ∃ m, m > n := by
  intro n
  exact ⟨n + 1, Nat.lt_succ_self n⟩

/-- 但「存在一個比所有自然數都大的數」是假的（取 `n = m` 就矛盾）。 -/
theorem not_exists_biggest : ¬ ∃ m : Nat, ∀ n, m > n := by
  intro h
  obtain ⟨m, hm⟩ := h
  exact Nat.lt_irrefl m (hm m)

/-- 「不存在 `x` 使 `P x`」等價於「對所有 `x`，`¬ P x`」。直覺主義可證。 -/
theorem not_exists_iff {α : Type u} (P : α → Prop) :
    (¬ ∃ x, P x) ↔ ∀ x, ¬ P x := by
  constructor
  · intro h x hx
    exact h ⟨x, hx⟩
  · intro h hex
    obtain ⟨x, hx⟩ := hex
    exact h x hx

/-- 「不是所有 `x` 都 `P`」推出「存在 `x` 不 `P`」，這方向需要排中律。 -/
theorem counterexample {α : Type u} (P : α → Prop) (h : ¬ ∀ x, P x) :
    ∃ x, ¬ P x :=
  Minilib.not_forall.mp h

end MyProofs
