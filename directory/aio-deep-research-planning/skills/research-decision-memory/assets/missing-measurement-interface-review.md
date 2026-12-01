# Missing-measurement interface review

## Interface decision

Choose what to estimate before choosing what the API returns. For the synthetic cart durations `[0, null, 12]`, the measured-cart mean is 6 seconds across two measured carts, with one measurement missing. The measured zero contributes to the mean; `null` does not. Reject zero fill: it returns 4 seconds across three carts with the same missing count, but answers a different question. Require explicit `null` rather than an omitted duration. If all measurements are missing, return a `null` mean and a denominator of zero.

| API field | Requirement |
| --- | --- |
| `rows` | R1: retain one input row per sampled cart. |
| `rows[].seconds` | R2: express measured duration in seconds; `null` is unmeasured. |
| `meanSeconds` | R3: average measured durations only; return `null` when none are measured. |
| `denominator` | R4: expose the number of contributing carts. |
| `missing` | R5: expose how many sampled carts lack a measurement. |

## Replay from the checkout

From the repository root, run `node --test --test-name-pattern=0d419928 test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. Criterion `0d419928` (measured-cart API decision and rejected zero fill) checks both responses against the same estimand and checks the all-missing case. The local `compareMissingValues` fixture compares in-memory results; it does not change an API, approve a contract, or assign ledger credit.
