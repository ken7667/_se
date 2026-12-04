/-
# Proofs.Connectives

邏輯連結詞 `∧`（且）、`∨`（或）、`¬`（非）、`↔`（若且唯若）。
Lean 把 `p ∧ q` 看成「一對證明」，`p ∨ q` 看成「其中一邊的證明加上標籤」。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

/-- 且的交換律。`rcases` 拆開一對，`⟨_, _⟩` 重新組一對。 -/
theorem and_swap (p q : Prop) (h : p ∧ q) : q ∧ p := by
  rcases h with ⟨hp, hq⟩
  exact ⟨hq, hp⟩

/-- 或的交換律。`cases` 分成兩個情況，各自挑選 `left` / `right`。 -/
theorem or_swap (p q : Prop) (h : p ∨ q) : q ∨ p := by
  cases h with
  | inl hp => exact Or.inr hp
  | inr hq => exact Or.inl hq

/-- 且的交換律，寫成 `↔`。`constructor` 每個方向各生一個目標。 -/
theorem and_comm_iff (p q : Prop) : p ∧ q ↔ q ∧ p := by
  constructor
  · intro h
    exact and_swap p q h
  · intro h
    exact and_swap q p h

/-- 或的交換律，寫成 `↔`。 -/
theorem or_comm_iff (p q : Prop) : p ∨ q ↔ q ∨ p := by
  constructor
  · intro h
    exact or_swap p q h
  · intro h
    exact or_swap q p h

/-- `∧` 對 `∨` 的分配律。只需要情況分析，不需要排中律。 -/
theorem and_or_distrib (p q r : Prop) : p ∧ (q ∨ r) ↔ (p ∧ q) ∨ (p ∧ r) := by
  constructor
  · intro h
    rcases h with ⟨hp, hq | hr⟩
    · exact Or.inl ⟨hp, hq⟩
    · exact Or.inr ⟨hp, hr⟩
  · intro h
    rcases h with ⟨hp, hq⟩ | ⟨hp, hr⟩
    · exact ⟨hp, Or.inl hq⟩
    · exact ⟨hp, Or.inr hr⟩

/-- 德摩根律（析取版），直覺主義即可證。 -/
theorem not_or_iff (p q : Prop) : ¬ (p ∨ q) ↔ ¬ p ∧ ¬ q := by
  constructor
  · intro h
    exact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩
  · intro h hpq
    rcases h with ⟨hnp, hnq⟩
    cases hpq with
    | inl hp => exact hnp hp
    | inr hq => exact hnq hq

/-- `↔` 的反身性。 -/
theorem iff_refl (p : Prop) : p ↔ p := ⟨id, id⟩

/-- `↔` 的遞移律。 -/
theorem iff_trans (p q r : Prop) (h1 : p ↔ q) (h2 : q ↔ r) : p ↔ r :=
  ⟨fun hp => h2.mp (h1.mp hp), fun hr => h1.mpr (h2.mpr hr)⟩

end MyProofs
