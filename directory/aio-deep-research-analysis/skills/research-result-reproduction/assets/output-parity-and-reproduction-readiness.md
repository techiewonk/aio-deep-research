# Offline reproduction boundaries

From the checkout root, exercise the shared fixture and the existing population and grouped-export checks:

```sh
node --test test/research-result-reproduction/scripts/check-output-parity-and-reproduction-readiness.test.mjs test/research-result-reproduction/scripts/check-design-population-and-numerical-balance.test.mjs test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs
```

These checks use invented records only. Use the base reproduction worklist for generic identity and metric comparisons. The scoped helpers below consume structured records; they do not run a notebook, restore dependencies, start a container, verify authorization, or reproduce a published result.

## Compare the result and the conditions that produced it

- **Legacy behavior.** Pin both code revisions and the shared inputs and environment record. Compare the two externalized parameter values to the declared values. Check the ordinary mean within tolerance, the exclusion count exactly, and each adverse case separately. The seeded rerun still gives mean `6` but excludes zero rows instead of one, serializes its missing case differently, and changes an invalid-input error. An independent structural gate checks the declared parameter and layer inventory even if behavior matches. The fixture is a paired local toy calculation, not a port certification or an inspector for arbitrary source code.
- **Population receipt.** Reuse `reconcilePopulation` for eligible IDs, ordered attrition, variable identity, and named result tolerances. Add field evidence locators and pair the reported and observed exclusion count at each step. A missing observed step is unknown, not a measured zero. The fictional substitute field and omitted step leave the named mean within tolerance but classify the receipt as `substituted`, not exact. Other mismatches also block exact wording.
- **Pre-change readiness.** Compare the resolved lock records, including transitive pins, and check the required metric roster independently. An altered transitive pin and absent metric both keep readiness open. A measured zero can satisfy the pinned metric; an omission cannot. This is lock receipt reconciliation, not dependency resolution or environment restoration.
- **Methods readiness.** A missing exclusion rule is a drafting repair; inaccessible data is a separate access blocker that survives that repair. The receipt does not imply a rerun, data transfer, or deposit.

## Check lineage and numerical boundaries

- **Notebook exports.** Compare immutable input, source, paired script, and render-byte digests against the registration. Check every declared panel before assembling a review set. Keep a stale render, absent panel, and recorded failure visible. A dependent member is blocked; an independent fixture pass remains visible. These are checks of submitted local lineage records, not renderer or notebook execution.
- **Invented spectrum.** Bind the acquisition record, axis and signal units, exact increasing offset grid, and fixed peak windows. Integrate signed sample areas by the trapezoid rule within the windows. The fixture expects `+2` and `-3` in signal-times-axis units; flipped signs fail and a reversed or shifted grid is rejected before comparison. No instrument or native spectrum format is involved.
- **Invented trajectory.** Compare the expected frame roster and declared energy and position-change bounds. Retain a missing frame, inconsistent energy, and a wrap-like position jump together; do not issue the versioned position range for that trace. This is an arithmetic check of precomputed toy points, not simulation, unwrapping, or molecular validation.
- **Mock container receipt.** Retain the image match separately from architecture support and the recorded startup, health, and shutdown fields. An unsupported architecture or failed shutdown is not cleared by matching identity or a startup pass. Nothing was started, rerun, or deployed.

## Evidence still open

The existing grouped-export comparison tests a dropped all-missing group and the matching group values. It does not exercise the translated aggregation, categorical baseline, or missing-value behavior in pinned R and Python runtimes. A clean ordered notebook replay also remains open: an actual fresh runtime must expose the out-of-order dependency, then reproduce the frozen result from the corrected script with the original input bytes unchanged. Neither gap can be closed by a successful comparison of modeled records.
