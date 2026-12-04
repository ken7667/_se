/-
# Proofs.NumberTheory

直接重用 minilib `Minilib.NumberTheory` 已證好的數論定理。
這一層展示：自己的專案可以站在別人（這裡是 minilib）的證明之上，
而不必重寫每一段證明。
-/

import Minilib

set_option autoImplicit false

namespace MyProofs

open Minilib.NumberTheory

/-- `2` 是質數（重用 minilib）。 -/
theorem two_is_prime : Prime 2 :=
  prime_two

/-- 質數無上限：對任何 `n`，都存在比 `n` 大的質數（Euclid 的證法，重用 minilib）。 -/
theorem primes_unbounded (n : Nat) : ∃ p, n < p ∧ Prime p :=
  exists_prime_gt n

/-- Bézout 恆等式：`gcd a b` 可寫成 `x*a + y*b`（重用 minilib）。 -/
theorem bezout_demo (a b : Nat) :
    ∃ x y : Int, x * (a : Int) + y * (b : Int) = (Nat.gcd a b : Int) :=
  bezout a b

/-- Euclid 引理：質數整除乘積，就整除其中一個因數（重用 minilib）。 -/
theorem euclid_lemma_reuse {p a b : Nat} (hp : Prime p) (h : p ∣ a * b) :
    p ∣ a ∨ p ∣ b :=
  euclid_lemma hp h

/-- 把「質數無上限」用在具體數字上：存在大於 100 的質數。 -/
theorem prime_gt_hundred : ∃ p, 100 < p ∧ Prime p :=
  primes_unbounded 100

end MyProofs
