# Offline evaluation ledgers

Use these checks to review fictional records alongside the skill's matched evaluation, not to replace it. They do not run workflows, measure latency, contact adapters, collect traces, establish human approval, or verify scientific claims. An identifier in a fixture is a placeholder, not proof that the referenced evidence exists.

## Compare workflow records

- Freeze a fixture and rubric digest for both plans. Supply each plan's stage IDs, roles and handoff endpoints. Match the recorded stage IDs to that plan. Record the supplied duration in milliseconds, failed check count and evidence-completeness label per observed stage. An absent stage carries nulls, not zeros. Stage times are not an end-to-end measurement; do not sum parallel stages to infer elapsed time.
- Read a handoff digest from the declared producer's stage only. Attribute a missing or malformed digest to that role even when the consumer also reports a problem. Distinguish an absent producer from a producer record without its digest. Digest shape is checked; the underlying artifact is not retrieved or hashed by this check.
- Keep activation, artifact correctness, grader dissent and fresh holdout eligibility separate. Reuse the existing `caseLedger` check for the fictional unmatched-row example.

## Gate decisions and account for receipts

- Route a local read-only proposal to an evaluation reviewer. Route a governed-data proposal to a data steward and a change reviewer. The latter is blocked without both handling approval and rollback evidence references. Once the references are present, the proposal still awaits review; the helper only checks their shape.
- Tie aggregate and subgroup counts to their own evidence IDs. Keep subgroup losses visible alongside any aggregate gain, and keep the named owner decision and later calibration follow-up pending. The helper takes declared matched counts and does not test whether the sample was matched.
- Admit only complete synthetic review envelopes with the expected evidence ID, adapter, receipt and finding IDs, verdict and finite score. A negative verdict can be admitted; an incomplete transport cannot earn a score. This is not a live adapter check.
- Reconcile returned items by requested ID and attempts by attempt ID. Count each recorded attempt's cost in integer fixture units, including failed attempts and retries. Collapse duplicate receipts, reject conflicting ones, and report missing IDs separately. The observed sum excludes unknown costs and is not a final bill.

## Classify outcomes and stage bounded changes

- Keep an explicit exclusion separate from an ambiguous abstract awaiting review. `screenFixture` routes a supplied eligibility label; it does not classify abstract text. Reuse `promptVariantReview` to separate repeat agreement from correctness against a sealed reference. Unanimous repeats cannot resolve a missing reference.
- Compare the declared actual and frozen plans. In the toy analysis, distinguish disclosed exploration, changed-plan work mislabeled confirmatory, and refusal to disguise it. This check classifies an explicit disclosure and response; it does not detect concealed plan changes or establish that an analysis is valid.
- Intake only fixture runs named in the supplied allowlist. Retain evidence ID, run, cycle, check, diagnosis and owner, not raw traces or extra fields. Route an absent check to the rubric owner and an unwired check to the integration owner. Record a reviewed judgment without opening a defect. Stage one narrow proposal per check and diagnosis only after at least three unique evidence IDs (the default threshold) spanning at least two cycles. A proposal is not a patch or approval to change anything.

## Checkout checks

The shared fixture imports `scripts/check-execution-topology-and-review-integrity.mjs` from this skill. The existing bundles cover the case ledger and pressure-record shape. From the checkout root:

```sh
node --test test/research-skill-evaluation/execution-topology-and-review-integrity.test.mjs test/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.test.mjs test/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.test.mjs
```

The pressure criteria remain open: the supplied records cannot establish fresh isolated arms, a pre-amendment baseline failure, or candidate rejection with uncertainty preserved under urgency. The stale-data and unsupported-citation observations are separate requirements and cannot substitute for each other.
