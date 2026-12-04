/-
# Proofs.Induction

自然數歸納法。Lean 的 `induction` 就是對 `Nat` 用它的遞迴原理 `Nat.rec`。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

/-- 對所有 `n`，`0 + n = n`。看似顯然，但 `+` 是對「第二個」參數遞迴定義的，
    所以 `n + 0 = n` 是 `rfl`，`0 + n = n` 卻需要歸納。 -/
theorem zero_add' (n : Nat) : 0 + n = n := by
  induction n with
  | zero => rfl
  | succ k ih => rw [Nat.add_succ, ih]

/-- 自己定義一個「加倍」函式，加法版。 -/
def double : Nat → Nat
  | 0 => 0
  | n + 1 => double n + 2

/-- 對所有 `n`，`double n = 2 * n`。歸納時 `omega` 負責收尾的算術。 -/
theorem double_eq (n : Nat) : double n = 2 * n := by
  induction n with
  | zero => rfl
  | succ k ih =>
    simp only [double]
    omega

/-- 兩次加倍等於加四倍：`double (double n) = 4 * n`。 -/
theorem double_double (n : Nat) : double (double n) = 4 * n := by
  induction n with
  | zero => rfl
  | succ k ih =>
    simp only [double]
    omega

end MyProofs
