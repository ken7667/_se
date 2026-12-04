/-
# Proofs.Classical

`False`、矛盾、以及需要排中律（`Minilib.em`）的經典邏輯。
注意：`dne`、`not_and_to_or`、`peirce` 都會用到 `Minilib.em` 這條公理。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

/-- 從 `False` 可以推出任何命題。`exfalso` 把目標換成 `False`。 -/
theorem from_false (p : Prop) (h : False) : p := by
  exfalso
  exact h

/-- 同時握有 `p` 與 `¬ p` 時，可以推出任何命題。 -/
theorem both_ways (p q : Prop) (hp : p) (hnp : ¬ p) : q := by
  contradiction

/-- 逆否命題：`p → q` 給出 `¬ q → ¬ p`。不需要排中律。 -/
theorem contra (p q : Prop) (h : p → q) : ¬ q → ¬ p :=
  Minilib.contraposition h

/-- 雙重否定消去 `¬¬p → p`，需要排中律。這裡重用 minilib 的 `dne`。 -/
theorem dne' (p : Prop) (h : ¬ ¬ p) : p :=
  Minilib.dne h

/-- 德摩根律（合取版）：`¬(p ∧ q) → ¬p ∨ ¬q`。需要排中律。 -/
theorem not_and_to_or (p q : Prop) (h : ¬ (p ∧ q)) : ¬ p ∨ ¬ q := by
  cases Minilib.em p with
  | inl hp => exact Or.inr (fun hq => h ⟨hp, hq⟩)
  | inr hnp => exact Or.inl hnp

/-- Peirce 定律 `((p → q) → p) → p`。經典邏輯成立，但沒有排中律證不出來。 -/
theorem peirce (p q : Prop) : ((p → q) → p) → p := by
  intro h
  cases Minilib.em p with
  | inl hp => exact hp
  | inr hnp =>
    apply h
    intro hp
    exact absurd hp hnp

/-- 直接把排中律當定理用。 -/
theorem excluded_middle (p : Prop) : p ∨ ¬ p :=
  Minilib.em p

end MyProofs
