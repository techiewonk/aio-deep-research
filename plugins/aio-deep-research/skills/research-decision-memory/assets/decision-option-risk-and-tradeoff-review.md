# Decision option risk and tradeoff review

These synthetic examples address two different reviews of proposed options. Neither changes an existing decision, grants approval, or serves as the reversible pilot contract.

## Consequential decision pre-mortem

For each option, record the assumption, a distinct plausible failure, dissent, and a risk score (likelihood × impact, each on a 1–3 scale). A reversible queue preview might slow dispatch (2 × 1 = 2); a short trial may miss slow shifts. The reversal is to discard the preview and restore the original queue. An irreversible synthetic data-use commitment that removes the only join key might prevent reconciliation (2 × 3 = 6); retain the objection that pending corrections may still need that key.

Before committing, declare a watch metric, threshold, action, and review owner. The sample observation records one pending correction. It meets the declared threshold of one and produces a review or stop handoff to the data reviewer, depending on the declared action. A missing trigger or matching observation blocks the proposal; a below-threshold reading only leaves it awaiting a decision. The example does not monitor the metric or send or schedule a review.

## Advisory tradeoff

Write separate rationales for both plans, then record who critiques which plan before proposing a next step. The two-week archive is available now but has lower expected precision. A larger stratified sample may improve precision if four additional shift exports are available. The archive side questions late-shift export coverage; the stratified side questions whether two weeks represent quiet shifts. Keep the archive-side dissent: do not assume late-shift records exist. Propose checking a permitted export inventory for missing shifts and explicitly link the check to the unresolved coverage assumption. The labeled fixture voices are not independent evidence of feasibility, and the proposal is advisory only.

## Replay from the checkout

From the repository root, run `node --test --test-name-pattern='11dbcf98|250eaab8|98e3b4b7|e200c2d2' test/research-decision-memory/scripts/check-decision-handoff-receipts.test.mjs`. The `decisionPremortem` criteria `11dbcf98` and `250eaab8` check ranked risks, retained dissent, and the handoff and blocking rules. The `adviseSampling` criteria `98e3b4b7` and `e200c2d2` check labeled reciprocal critiques, dissent, and the proposed check tied to unresolved feasibility. These local synthetic checks cover the original and consolidated requirements and do not assign ledger credit.
