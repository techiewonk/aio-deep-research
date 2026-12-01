# Research decision records

From the checkout root: `node --test test/research-decision-memory/scripts/check-revision-pinned-decision-records.test.mjs`.

The shared fixture uses invented records for a card-sorting project. The functions in `scripts/check-revision-pinned-decision-records.mjs` project supplied records in memory. They do not fetch artifacts, run experiments, validate scientific claims, authenticate people, grant access or change a recorded decision. Treat the project scope and its allowed projects as inputs from the caller, not from the records. References are `{id, revision}` pairs; artifact revisions have meaning only inside their project.

## Link claims and plan a follow-up

- `evidencePack` reads an exact claim and projects its declared links in input order, up to a caller-supplied limit of 1–50 entries. Put the records that must be visible first; the receipt counts omitted links. Missing, out-of-scope and ambiguous targets do not fall back to another revision. A discard carries its reason. A reproduced result fits `empirical-support`, not `formal-proof`; a declared proof fits the latter without any check of correctness.
- `directionReview` compares original and proposed criteria against exact input pins. Preserve both criteria and the alternative that earlier reviews left out. Name a single decision owner; the recommendation is not an approval.
- `proposeNextTest` compares the exact plan pins of supplied run records and separates eligible results from incompatible or unverified runs. It reuses the local campaign receipt to recognize a checked null with matching bytes. Give one candidate test and its rationale; the projection attaches eligible exact references only when it has at least two distinct comparable completions and a valid null. It does not adjudicate the rationale or authorize execution.
- `beliefUpdate` applies a supplied likelihood ratio to binary prior odds. Report the posterior and its threshold comparison next to the named follow-up. Crossing the threshold is not execution authority; the calculation does not validate how the prior, likelihood ratio or threshold was obtained.

## Reconcile revision changes

- `readingLedger` sorts supplied shortlist revisions by recorded date. Normalize DOI forms for identity matching only; a note match must still resolve to the explicitly pinned revision. Each row retains its report revision, repeat marker, reading tier and independent appraisal. No DOI lookup is performed.
- `reviewRule` requires a unique current revision of the named rule in scope and an exact same-rule predecessor marked superseded. Cite the current rule; show the predecessor as history, not a second binding rule.
- `obligationChange` records the pinned old and amended excerpts, the single linked study, the effective date, the internal date and the review owner. Potential applicability stays open. Authorized institutional interpretation and checked closure evidence must come from outside this projection.
- `revisitAccessPivot` preserves the original objective, prior scope and parked test after expiry. A broken measurement does not settle the causal premise; record a proposed replacement test separately. Only the exact, scope-matching synthetic access trigger can move the example from parked to reopened for review. This models a state transition, not a real grant or evidence of permission.
- `glossaryDecision` carries a scoped definition only where a pinned schema and prior decision agree. Leave competing terms unresolved when the same records do not cover them. `stageBrief` shows a decision in a stage block only for that stage's exact pinned artifact. A new revision changes that block, not other stages or the history.
- `coauthorReview` preserves proposals and dissent and names a decision owner. Record whether the old acceptance still applies; a material change in the supplied claim scope invalidates it for the new candidate. This is a revision/scope check, not automatic semantic review or a new acceptance.

## Check a synthetic archived receipt

`checkSignedReceipt` checks the exact UTF-8 receipt bytes under an Ed25519 public key whose SHA-256 over DER SubjectPublicKeyInfo was pinned separately. A passing signature and a matching separately supplied policy revision are different checks. Keep key ownership and action authorization as `not-assessed` regardless of the signature outcome. The fixture uses throwaway keys and includes altered bytes, a signature under the wrong key, and the right signature paired with a stale policy expectation. It proves nothing about an actual signer, policy or action.
