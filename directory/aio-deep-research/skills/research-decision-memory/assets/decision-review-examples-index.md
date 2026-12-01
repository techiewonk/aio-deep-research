# Decision review examples

The examples are now organized by review task. They use synthetic records only: none grants approval, changes a prior decision, monitors a watch point, contacts a reviewer, activates an agent, or demonstrates real feasibility or adoption.

## Interface decision

[Review the measured-cart API contract and rejected zero fill](missing-measurement-interface-review.md#interface-decision).

## Consequential decision pre-mortem

[Rank distinct risks and declare a review trigger before commitment](decision-option-risk-and-tradeoff-review.md#consequential-decision-pre-mortem).

## Rollout and adoption review

[Review training and rollback handoffs](rollout-and-adoption-review.md#rollout-proposal-and-rollback), [compare screening rates on the same cohort](rollout-and-adoption-review.md#screening-rates-on-the-same-cohort), and [assess later use and bypass evidence](rollout-and-adoption-review.md#later-use-and-bypass-evidence).

## Advisory tradeoff

[Exchange labeled critiques and propose a feasibility check](decision-option-risk-and-tradeoff-review.md#advisory-tradeoff).

## Replay from the checkout

From the repository root, run `node --test test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. Each subtest labels its packet fragment and criterion digest prefix and checks both the original and consolidated requirements using synthetic local records. The replay does not assign ledger credit.
