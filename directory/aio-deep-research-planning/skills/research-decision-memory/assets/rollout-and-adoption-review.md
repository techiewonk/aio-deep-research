# Rollout and adoption review

## Rollout proposal and rollback

Record training status, the responsible owner, the handoff revision, and the review date for each team. Cart Alpha is trained but remains `proposed`; the Alpha lead owns `alpha@1` and the January 9 recheck. Cart Beta stays `paused-training` with the Beta lead, `beta@1`, and a January 10 recheck. Record the rollback separately: the screening lead owns restoration to `screening checklist@1` and the January 12 recheck. These are declared handoffs, not an authorized release or an executed rollback.

## Screening rates on the same cohort

Divide both the screening count and the error count by the eligible item count. Compare rates only when the frozen cohort basis and eligible count both match. In the synthetic 20-item cohort, screening coverage goes from 12/20 to 16/20 and errors per eligible item from 3/20 to 2/20. Reject a different cohort even if its count matches; reject a changed eligible count even if the cohort label matches. If the follow-up is missing or invalid, leave the comparison open.

## Later use and bypass evidence

Assess adoption separately from the rollout proposal. Count only later, permitted, eligible items. Require a cited use record for the handoff revision before counting the item as verified use. In the sample, `cart-31@1#handoff` records use of `checklist@2`, while `cart-32@1#old-checklist` records a bypass. Report one verified use out of two, and leave the bypass follow-up open under the screening lead. Missing or stale evidence means use is unverified, not that a bypass was observed. An empty eligible set has no rate. These fixture observations do not establish actual adoption.

## Replay from the checkout

From the repository root, run `node --test --test-name-pattern='3bbfe18c|52a189ec|7e0b5665' test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. The `reviewRollout` criteria `3bbfe18c` and `52a189ec` check the training pause, matched-denominator rules, and rollback handoff. The `observeAdoption` criterion `7e0b5665` checks revision-bound use and an open bypass follow-up. These local synthetic checks cover the original and consolidated requirements, are separate from the reversible pilot contract, and do not assign ledger credit.
