/-
# Axioms

對每一個定理執行 `#print axioms`，看它最終依賴哪些公理。
理想情況是：不需額外公理的定理只依賴 Lean 的三個標準公理
（`propext`、`Classical.choice`、`Quot.sound`），或完全不依賴任何公理。
經典邏輯的定理會多出 `Minilib.em`（排中律）。
-/

import Proofs.Implication
import Proofs.Connectives
import Proofs.Classical
import Proofs.Quantifiers
import Proofs.Induction
import Proofs.NumberTheory

#print axioms MyProofs.imp_self
#print axioms MyProofs.modus_ponens
#print axioms MyProofs.chain
#print axioms MyProofs.swap_args
#print axioms MyProofs.curry
#print axioms MyProofs.chain_minilib

#print axioms MyProofs.and_swap
#print axioms MyProofs.or_swap
#print axioms MyProofs.and_comm_iff
#print axioms MyProofs.or_comm_iff
#print axioms MyProofs.and_or_distrib
#print axioms MyProofs.not_or_iff
#print axioms MyProofs.iff_refl
#print axioms MyProofs.iff_trans

#print axioms MyProofs.from_false
#print axioms MyProofs.both_ways
#print axioms MyProofs.contra
#print axioms MyProofs.dne'
#print axioms MyProofs.not_and_to_or
#print axioms MyProofs.peirce
#print axioms MyProofs.excluded_middle

#print axioms MyProofs.add_zero_all
#print axioms MyProofs.exists_square_four
#print axioms MyProofs.exists_weaken
#print axioms MyProofs.forall_exists_bigger
#print axioms MyProofs.not_exists_biggest
#print axioms MyProofs.not_exists_iff
#print axioms MyProofs.counterexample

#print axioms MyProofs.zero_add'
#print axioms MyProofs.double_eq
#print axioms MyProofs.double_double

#print axioms MyProofs.two_is_prime
#print axioms MyProofs.primes_unbounded
#print axioms MyProofs.bezout_demo
#print axioms MyProofs.euclid_lemma_reuse
#print axioms MyProofs.prime_gt_hundred
