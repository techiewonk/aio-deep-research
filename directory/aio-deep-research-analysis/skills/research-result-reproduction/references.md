# research-result-reproduction references

Worked examples and method guides for the research-result-reproduction skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="clean-replay-and-reproduction-target-review"></a>

## Local reproduction review

Keep target selection, replay readiness, and result comparison separate. A startup demo does not establish a metric result. A valid protocol does not mean a rerun happened. Matching numbers do not establish agreement when the sample changed.

From the checkout root, run the shared offline fixture:

```text
node --test test/research-result-reproduction/scripts/check-clean-replay-and-reproduction-target.test.mjs
```

The fixture calls `scripts/check-clean-replay-and-reproduction-target.mjs` with fictional records. It reuses the owner's seeded toy replay, target inventory, and population comparison rather than replacing the existing reproduction worklist.

### Review the target and bind the protocol

- `reviewReproductionTarget` classifies the documented entry points by purpose and selects the unique smallest evaluation scope for the named metric. If a paper passage and the selected config disagree, the receipt preserves the exact wording or setting, locator, and revision of each. Leave the discrepancy open. In the fixture, a substitution requires both a written decision bound to that conflict and a separate fictional grant bound to the decision. The receipt labels the result `modeled-authorized-substitution` and keeps the conflict visible. Fixture data cannot authorize a real substitution.
- `bindProtocol` records the claim, both measurement definitions, comparison rule, and controls before results are reviewed. An exact target requires matching code, inputs, procedure, environment, and evaluation identities, the same measurement, a pinned seed, and a fixed absolute tolerance. An unknown environment leaves the protocol open. A statistical target binds a same-measurement interval criterion, a predeclared method, and a distinct seed schedule. A conceptual target can change the measurement, but must explain the change and state the contrast and expected direction. `protocol-bound` is a plan status, not an outcome.

### Check replay readiness and compare records

- `cleanReplay` matches the declared clean kernel, lock digest, exact offline dependency digests, and seed tuple. A stale kernel or missing dependency blocks generation and comparison; there is no fallback. The prior output is hashed for traceability, never modified or used as a baseline. Only after all gates pass does the seeded JavaScript toy generate and compare fresh output digests.
- `compareImplementationReceipts` binds the named metric, definition revision, and unit. It treats unique sample IDs as an unordered set and reports missing and added IDs. A dropped ID is sample drift even when the estimates coincide. Only on the same sample does the receipt report whether the numeric difference is at or below the fixed absolute tolerance.

This fixture does not start a notebook, restore packages, inspect a live kernel, execute a second native implementation, authenticate an approval, or verify a real research result.

<a id="design-population-and-numerical-balance-receipts"></a>

## Reproduction receipts for fictional results

Use the [base reproduction worklist](SKILL.md) for generic identity and metric comparisons. Run the scoped fixtures from the checkout root:

```sh
node --test test/research-result-reproduction/scripts/check-design-population-and-numerical-balance.test.mjs test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs
```

These are local checks on invented school, office, and mathematical records. They do not establish reproduction of a real study, independent human involvement, tool availability, or scientific support.

### Bind design, population, and evaluation before interpreting a match

- **Design trace:** Record each design choice as a versioned source locator, named configuration field, and expected value. Pin the split and metric separately. In the fictional handbook example, compare all configuration fields and require the changed fields to contain only the intended window setting. Retain the full configuration identity and a SHA-256 of the raw result bytes for each run; a newline change breaks the pinned byte comparison. Neither matched hashes nor a changed score excuse a different split or metric. See also the [benchmarking skill](../research-algorithm-benchmarking/SKILL.md) for the full set of controls to check in a real comparison.
- **Population reconciliation:** Compare exact eligible IDs, exclusions by named attrition step, and variable identity before calling two outputs equivalent. Check only the named cells against their fixed tolerances. Two independent toy calculations can return the same slope on different samples; even a cell within tolerance cannot clear a substituted predictor or a changed attrition step. The [existing offline export fixture](#offline-export-check) covers missing-group policy and standard-error convention: retaining a group with `n=0` and unmeasured statistics is not equivalent to silently dropping it. This is not evidence of genuine cross-runtime agreement.
- **Draft crosswalk:** Carry the frozen plan digest, the actual evaluation record digest, declared timing and evaluation type, the numerical replay status, all failed attempts, and reviewer independence status. A threshold selected after outcome access stays ineligible for confirmatory wording even when the count matches exactly. An exploratory evaluation with a failed rerun remains nonconfirmatory, with failure and absent review visible to the writer. Apply the [preregistration chronology rules](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-preregistration/SKILL.md) to authorized real records; this fixture does not authenticate timing, verify review, or approve wording.

### Check denominators, coordinates, and numerical balance separately

- **Nested filters:** Replay the stored parent and child rules on generic school-event scores under the frozen transform revision. Record the child numerator `2`, parent denominator `3`, and original event denominator `5`; do not use the global total for the parent-relative rate. Wrong parent or transform revision blocks the count comparison, even if the stored totals appear plausible.
- **Analytic line:** Freeze axis order, units, line coordinates, time points, and tolerance. The seeded line on the invented points field yields `[14, 16]` and `[22, 24]` at two times, with zero maximum absolute error. Reject swapped axes or missing units before comparing values, and treat a shifted line as a different sample.
- **Fraction grid:** On an abstract two-component grid, require finite fractions in `[0, 1]` and a sum of one within tolerance. Compare refinement only at matching coordinates under a separate tolerance. An invalid new midpoint can coexist with stable shared points; stability is neither conservation nor experimental evidence. No real material properties, phase-equilibrium model, or experimental evidence are supplied.

### Clean rebuild evidence still open

The [existing rebuild notes](#native-checks-still-open) distinguish a fresh notebook replay from cached state, and locked-report restoration from regeneration. No native notebook, pinned R report, or pinned toolchain rebuild is evidenced here. For notebooks, retain the actual clean ordered execution outcome, kernel and dependency identities, parameters and seed, and regenerated export status and digest. For a locked report, retain the restoration result separately, check declared input closure, and compare regenerated table bytes to the pinned reference. For a toolchain, an actual clean rebuild under matched tool pins is required; a floating replacement is drift and matching an output or manifest digest alone cannot clear it.

<a id="method-mesh-and-rerun-workspace-handoff"></a>

## Offline reproduction handoff

Use these receipts before planning a rerun. They distinguish gaps in a reported method, failures in a numerical comparison, and conflicts in a proposed workspace layout. They consume declared records, not live state. For comparing two recorded runs and their identities, use the worklist in the [reproduction skill](SKILL.md).

From the checkout root, replay the single fictional handoff fixture:

```sh
node --test test/research-result-reproduction/offline-reproduction-handoff.test.mjs
```

### Reconstruct the reported method

Give `reconstructMethod` a `paperRevision`, `reportedSteps` with distinct IDs and locators, and `ordering` edges (`before` and `after`). A `reported` edge needs a locator; an `inferred` edge needs a reason. Listing the steps does not establish their execution order. The candidate order is returned only if the edges give one unambiguous sequence. Inferred edges never become reported evidence.

For each required parameter, give its `name`, `step`, `checkedAt` locator, and either a located `reported` value or `null`. Supply any adaptation separately as `proposed` rows with `name`, `rule`, and `rationale`. The fictional shelf-inventory paper gives two located steps but no explicit order or stratification rule. A proposed grouping belongs to the adaptation and does not fill the paper's gap. The procedure remains `not-replication-ready`. Even `documentarily-specified` describes the supplied record only; no rerun was performed.

### Check resolution and quality separately

Give `meshReceipt` a plan with three increasing resolutions, distinct mesh digests, one pinned solver digest, a metric ID and unit, an absolute tolerance, and a minimum quality score on [0, 1]. Fix the plan before reading the observations. Observations must match the corresponding mesh, solver, and metric declarations. The receipt retains the expected and observed pins, both adjacent differences, and each resolution's quality flag. A known excessive difference is nonconvergence; a missing or unbound comparison cannot establish convergence. Quality is assessed independently.

The square-grid example exceeds the difference tolerance and also fails quality at the middle resolution. The finest row does not override either failure. An in-bounds receipt is limited to the declared toy measurements: no mesh generation, solver execution, or independent verification is implied.

### Review concurrent reruns and teardown

Give `rerunWorkspaceReceipt` each planned rerun's `id`, `workspace` ID, and `output`. Supply located workspace records with `id`, `site`, explicit boolean `dirty` and `unmerged` fields, and a recovery pointer if there is work to retain. The helper reuses the checkout's existing retention check for dirty and unmerged state. Unknown state also blocks teardown. Preserve a supplied pointer in the receipt; if none was supplied for retained work, report that gap instead of assuming it is recoverable.

The fixture treats outputs as virtual paths in one shared root. It compares slash variants, case, and dot segments, rejects traversal and out-of-format paths, and flags both direct and parent/child conflicts. Two runs also cannot share the same declared workspace concurrently. For the seeded pair, both reruns are blocked by the shared output, and the workspace with unmerged notes is retained with its pointer. Giving the runs distinct outputs does not clear the retention decision. No path is resolved on disk, no pointer is opened, and no scheduling or teardown is performed. `no-declared-conflict` and `no-retention-flag` are not permissions to act.

<a id="output-parity-and-reproduction-readiness"></a>

## Offline reproduction boundaries

From the checkout root, exercise the shared fixture and the existing population and grouped-export checks:

```sh
node --test test/research-result-reproduction/scripts/check-output-parity-and-reproduction-readiness.test.mjs test/research-result-reproduction/scripts/check-design-population-and-numerical-balance.test.mjs test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs
```

These checks use invented records only. Use the base reproduction worklist for generic identity and metric comparisons. The scoped helpers below consume structured records; they do not run a notebook, restore dependencies, start a container, verify authorization, or reproduce a published result.

### Compare the result and the conditions that produced it

- **Legacy behavior.** Pin both code revisions and the shared inputs and environment record. Compare the two externalized parameter values to the declared values. Check the ordinary mean within tolerance, the exclusion count exactly, and each adverse case separately. The seeded rerun still gives mean `6` but excludes zero rows instead of one, serializes its missing case differently, and changes an invalid-input error. An independent structural gate checks the declared parameter and layer inventory even if behavior matches. The fixture is a paired local toy calculation, not a port certification or an inspector for arbitrary source code.
- **Population receipt.** Reuse `reconcilePopulation` for eligible IDs, ordered attrition, variable identity, and named result tolerances. Add field evidence locators and pair the reported and observed exclusion count at each step. A missing observed step is unknown, not a measured zero. The fictional substitute field and omitted step leave the named mean within tolerance but classify the receipt as `substituted`, not exact. Other mismatches also block exact wording.
- **Pre-change readiness.** Compare the resolved lock records, including transitive pins, and check the required metric roster independently. An altered transitive pin and absent metric both keep readiness open. A measured zero can satisfy the pinned metric; an omission cannot. This is lock receipt reconciliation, not dependency resolution or environment restoration.
- **Methods readiness.** A missing exclusion rule is a drafting repair; inaccessible data is a separate access blocker that survives that repair. The receipt does not imply a rerun, data transfer, or deposit.

### Check lineage and numerical boundaries

- **Notebook exports.** Compare immutable input, source, paired script, and render-byte digests against the registration. Check every declared panel before assembling a review set. Keep a stale render, absent panel, and recorded failure visible. A dependent member is blocked; an independent fixture pass remains visible. These are checks of submitted local lineage records, not renderer or notebook execution.
- **Invented spectrum.** Bind the acquisition record, axis and signal units, exact increasing offset grid, and fixed peak windows. Integrate signed sample areas by the trapezoid rule within the windows. The fixture expects `+2` and `-3` in signal-times-axis units; flipped signs fail and a reversed or shifted grid is rejected before comparison. No instrument or native spectrum format is involved.
- **Invented trajectory.** Compare the expected frame roster and declared energy and position-change bounds. Retain a missing frame, inconsistent energy, and a wrap-like position jump together; do not issue the versioned position range for that trace. This is an arithmetic check of precomputed toy points, not simulation, unwrapping, or molecular validation.
- **Mock container receipt.** Retain the image match separately from architecture support and the recorded startup, health, and shutdown fields. An unsupported architecture or failed shutdown is not cleared by matching identity or a startup pass. Nothing was started, rerun, or deployed.

### Evidence still open

The existing grouped-export comparison tests a dropped all-missing group and the matching group values. It does not exercise the translated aggregation, categorical baseline, or missing-value behavior in pinned R and Python runtimes. A clean ordered notebook replay also remains open: an actual fresh runtime must expose the out-of-order dependency, then reproduce the frozen result from the corrected script with the original input bytes unchanged. Neither gap can be closed by a successful comparison of modeled records.

<a id="panel-pilot-reproduction-and-export"></a>

## Replay a fictional panel reproduction

From the checkout root, run:

```sh
node skills/research-result-reproduction/scripts/check-panel-pilot-reproduction.mjs
```

The command emits a plan, frozen source rows, result ledger, descriptive exhibit, and two offline export comparison receipts. It reads no external inputs. The script also exports `checkExhibit(exhibit)`: use it to check a retained copy against the current fixture. Only `matches-pinned-exhibit` passes. A current revision label alone is insufficient: the checker also compares the manifest, denominator, specification, estimates, diagnostics, interpretation, and caption. It checks this structured fixture, not arbitrary manuscript prose.

### What to check

- The fictional plan is dated 2021-01-01 and names 2021 and 2022 as pre-program years and 2023 as post-program. The complete-company rule yields 12 of 14 supplied rows and four of five companies. The entire outpost subgroup (company E) is lost: `E/2021` exists, `E/2022` has an unmeasured outcome, and `E/2023` is absent. `A/2021` is a measured zero and remains in the sample.
- The primary contrast is program minus comparison mean change from 2022 to 2023 among the retained companies. Its estimate is exactly zero on these inputs, not missing and not evidence of no causal effect. The matched-stratum sensitivity uses the same periods and target here because each retained stratum has one company per arm: its stratum contrasts are +1 and −1, yielding zero overall. Using 2021 instead of 2022 changes the contrast, so its +3 is separately labeled exploratory, never promoted to primary.
- The pretrend gap (+3) and negative-control placebo gap (+1) breach the plan's synthetic zero thresholds. Both failures stay in the result ledger with the attrition and sensitivity; the exhibit stays descriptive. The thresholds are fixture checks, not significance tests. No causal inference, uncertainty interval, or result beyond the complete sample is claimed.
- The exhibit uses the ledger's revision and plan/source digests. A prior source revision changes an excluded value and leaves the displayed estimates unchanged; its exhibit is still stale. Replacing the current denominator with the original 14 rows/five companies, or changing its displayed primary specification, also fails. Digests pin the script's JSON records, not independently authenticated dates or runtime identities.

### Offline export check

The before/after receipts compare fictional records, not runtime executions. Before repair both exports agree on eligible groups (headline `n=2`, estimate 2, SE 1; zero `n=2`, estimate 0, SE 0), but one drops the all-missing `unmeasured` group and declares a different missing-group policy. The receipt reports `mismatch`. The repaired record retains `unmeasured` with `n=0` and null estimate and SE; eligible groups and the declared sample-SD-over-square-root-n convention match, yielding `recorded-values-reconciled`. Matching values with a different SE convention do not pass.

Native Stata, R, StatsPAI, and Python execution, independent runtime equivalence (including missing-value and join semantics), and external or human validation were not observed. The fixture does not substitute for those checks or reproduce a published study.

<a id="reproduction-entrypoints-and-lineage-replay"></a>

## Offline reproduction checks

From the checkout root, run `node --test test/research-result-reproduction/scripts/check-reproduction-entrypoints-and-lineage-replay.test.mjs test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs`. The examples below are fictional local records. They do not exercise third-party projects, native runtimes, external interfaces, or instruments.

| Check | What to pin and compare | What stays unresolved |
| --- | --- | --- |
| Condition basis | Keep observation and requested reference conditions separate. Reject a different reported basis before comparing values. The toy affine model uses independent uncertainty inputs; its fixed interval is `[40, 52]` with a per-endpoint absolute tolerance of `1e-9`. | A carbonate-system model, real coefficients, covariance assumptions and scientific validation. |
| Causal pilot | Reuse `test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs`: identify the excluded subgroup and retained denominators, reproduce the primary and sensitivity rows, and tie both diagnostics and the exhibit to the same ledger. Reject an obsolete ledger or changed denominator/specification; retain the descriptive-only claim ceiling. | Native R or Stata execution and any inference on real data. |
| Entry map | For a pinned project revision, provide one reviewer route to the evidence and one analyst route to the procedure. A missing or wrong-revision setup locator leaves the step unverified; multiple current candidates leave the route unresolved. | Actual setup and usability. A recorded locator does not prove that the step worked. |
| Target intake | Classify the pinned records for startup, evaluation and ambiguous training separately. Propose the smallest documented evaluation scope that emits the target metric and bind review to its locator and revision. | No command dispatch or metric reproduction. A preprocessing conflict stays open; a real substitution needs both a record and independent authorization, not an approval field in fixture data. |
| Worker preflight | Preserve the login and worker records separately. Missing or mismatched worker interpreter blocks the run even when the environment labels agree. | A matching interpreter string is not worker execution, attestation, or a successful environment restore. |
| Mock table cell | Fix a source revision, exact cell and method locators, and a digest of the local inputs. Record an omitted seed as an assumption. Compare the independently specified expected draw and reported cell at the fixed absolute tolerance. | The paper's omitted seed is not recovered by numerical agreement. |
| Study lineage and branch rebuild | Record two ordered transformations and pin each receipt to its operation and ordered parent identities. A new input revision can stale receipts even if bytes agree. An input used by only one branch leaves the other branch untouched. Compare incremental output against a clean build using the pinned graph, including identity and bytes. | A clean build of the same incorrect graph cannot by itself establish dependency completeness. |
| Tutorial | Give each numbered step a checkpoint that names an observable output. Report missing prerequisites and unsupported interface instructions separately, even when a checkpoint exists in the fixture. | No real UI, human walkthrough, or setup completion. |
| Reference simulation | Pin the bit order and compare the known logical-qubit observable, not just sample count. Separately compare coarse and fine local trajectories to a closed-form toy endpoint and check norm at every state. | No hardware access, native simulation, or validation of a real physical model. |

<a id="seeded-replay-and-model-receipt-fixtures"></a>

## Local reproduction fixtures

From the checkout root, run the offline Node demo:

```text
node skills/research-result-reproduction/scripts/check-seeded-replay-and-model-receipts.mjs --demo
```

The demo uses fictional fixtures only and prints JSON. To compare already-recorded experiment identities and metrics instead, use `node skills/research-result-reproduction/scripts/check-reproduction.mjs WORKLIST.json`. That checker distinguishes declared substitutions and identity gaps, but does not execute reruns, validate notebook state or inspect provider receipts.

### Exact toy replay and five repeats

`replayToy(referenceSeeds, rerunSeeds)` uses three unsigned 32-bit seeds for three local streams. The split picks one held-out record, the initializer supplies the starting value, and the sampler draws twice with replacement from the remaining records. The measured quantity is the toy estimate, not held-out performance. Zero is a valid seed. Matching seeds and the same digest over the generated output give `exact-local-toy` within this invocation. Without a sampler seed the demo reports `blocked` without a rerun digest. It does not try a fallback generator.

`repeatToy(schedule)` takes five distinct pinned seed tuples and reports the estimates, their mean, and a separate nominal 95% Student t interval (4 degrees of freedom). The demo gives a mean of about 2.873 and interval [1.940, 3.806]. This illustrates the interval calculation for the mean toy estimate across seed draws; distinct tuples alone do not establish independent random replications or population coverage. The interval is not a replay criterion. No cross-runtime reproducibility is established.

### Offline model receipt comparison

`compareModelReceipts(reference, rerun)` expects declared input and prompt SHA-256 digests, a `modelRevision` string, and an optional nonnegative integer `usage` token count under the same counting convention. Matching request digests with different revisions are a model substitution; a changed request digest is a different request. Omitted or null usage is `unknown`; a measured zero stays `0`. No provider is contacted. Even matching declarations do not prove output identity or authenticate a receipt.

### Fixed regression-to-report example

`regressionFixture()` produces three payloads in the demo: a JSON ledger, a CSV coefficient table, and a plain-text coefficient plot. The same five sample IDs support the OLS slope of `2` and its nominal 95% t interval `[0.8379349136978913, 3.1620650863021087]`. The text plot rounds mark positions to tenths and carries the unrounded values separately. A second fit includes a duplicate predictor column; it records `fit-failed` without estimates or a substituted reduced fit. This only checks the intentionally duplicated column in the fixed toy, not general identifiability or interval coverage.

### Native checks still open

| Criterion prefix | Evidence still required |
| --- | --- |
| `0379f0f0` | A notebook that works with a stale in-memory parameter must fail in a clean kernel. An ordered rerun must bind the recorded parameter contract and regenerated export identity. |
| `2a388694` | Native pinned R restoration with a missing library, then a distinct stale-table regeneration outcome and rebuilt-table comparison against the pinned reference. A restoration failure is not a regeneration result. |
| `4fa18dcb` | A pinned R report rebuild must expose the effect of an undeclared changed input. The missing-library and stale-table checks also need distinct outcomes against the pinned reference. |
| `a8db6c36` | An out-of-order-only notebook must fail top-to-bottom in a clean kernel. An ordered rerun must record kernel, parameters and export status and identity. |
| `b33099bd` | A pinned Python notebook with a hidden seed and cached plot must fail the clean check, then bind the seed and regenerated plot to the recorded kernel. A clean ordered replay must also record the parameters and exported output identity. |

No Jupyter, Python, R restoration, Quarto or R Markdown execution was performed. The Node fixtures and generic identity comparison are not substitutes for that native evidence.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Local reproduction fixtures](#seeded-replay-and-model-receipt-fixtures)
- [Replay a fictional panel reproduction](#panel-pilot-reproduction-and-export)
- [Reproduction receipts for fictional results](#design-population-and-numerical-balance-receipts)
- [Offline reproduction checks](#reproduction-entrypoints-and-lineage-replay)
- [Offline reproduction boundaries](#output-parity-and-reproduction-readiness)
- [Local reproduction review](#clean-replay-and-reproduction-target-review)
- [Offline reproduction handoff](#method-mesh-and-rerun-workspace-handoff)
