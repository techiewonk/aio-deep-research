# Replay bounded formal evaluations

From the repository checkout root, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs
```

The first file replays the existing dependency trace. The second exercises the bundle with fixed synthetic data and Node built-ins only. The expected observations below are keyed by criterion hash. No upstream materials are needed to run these checks.

## Fragment F-2bd7ff235510c436

### Scoped threshold (`S-3e01f9a06c09c6a0`)

Criterion `e3d578c7a16a433a8a85c82b2efcc4986b8965a8e5790b7414778752ce84777f`.

- **Original:** For the local claim “corrected mean ≤ 5,” correct each reading by subtracting 1 and require four readings. A single corrected reading of 2 is a negative result with inadequate sample count. A four-reading fixture has corrected mean 7 and refutes the scoped claim with a passing reference check (`4 − 1 = 3`).
- **Consolidated:** One corrected reading of 7 is also inconclusive. Removing or failing the reference check makes the four-reading fixture untestable. A calibrated mean of exactly 5 does not refute the claim; that verdict is not proof of the claim.

### Circuit receipt (`S-48d98089390ff396`)

Criterion `3a597e63e508e7fdc8229d427f9b324c339ae4f0637fe61db9f1ab395f492753`.

- **Original:** Compare CX to CX preceded by two H gates on the control and followed by a global sign flip, and to CX followed by Z on the control. The local `local-real-statevector/v1` evaluator uses two qubits, real binary64 amplitudes, basis order `00, 01, 10, 11` with `q0` most significant, and absolute amplitude tolerance `1e-12`. It checks output normalization and compares all four basis inputs.
- **Consolidated:** Use one common sign for the entire circuit, not a separate sign per input. The first alternate circuit matches up to that sign; the Z variant matches on `00` but flips the nonzero amplitude for `10`, and neither common sign matches all columns. Hardware remains unverified; no external simulator or backend was used.

### Premise change (`S-5cd71a77a576b294`)

Criterion `0442be197194901f29cb4225d1eff9a3ac86d0b00d3ee7f3e2fdfb6aabc50050`.

- **Original:** Recompute the three-node model `(x, 2x, 2x+1)` from `(1, 2, 3)` to `(-2, -4, -3)`. Reject `x = -2` under invariant `x ≥ 0`, and report its candidate direction (`2x+1 < x`) separately. At `x = -1`, the invariant also rejects the candidate even though the candidate meets the bound.
- **Consolidated:** Reuse the `doubling-bound/v1` trace, which admits negative inputs to challenge the premise. The failing premise `A` reopens `I`, then `F`, with distinct missing checks: restore or replace the nonnegative-input bound, then verify the intermediate bound and final inequality over all admitted inputs. The unrelated square branch keeps its prior record. Rejection under the guarded model and failure over the expanded domain are different observations.

### Positive-real restriction (`S-5cd71a77a576b294`)

Criterion `1ed7b2f2c19b8abdc1ca1a42912b14a159eef4282d6fa9dc4495b1f7cea4ac26`.

- **Original:** Change the shared lemma's domain label from all reals to positive reals. Flag the all-real restatement and keep applications with missing or nonpositive lower bounds open.
- **Consolidated:** Reopen only uses of the changed lemma. The one application with exact positive lower bound `3 − 1 = 2` can reclose locally; the zero bound cannot discharge strict positivity. The unrelated claim is unchanged. This checks qualification and local evidence, not the lemma's proof.

## Fragment F-9a8717a7b858f87c

### Nonzero helper restriction (`S-5cd71a77a576b294`)

Criterion `3d7708a16aeda6d2e5c7783b0341a006942b2592d08c577ab7c078340103b424`.

- **Original:** Narrow the helper from all integers to nonzero integers and preserve the immutable prior audit. Reopen both direct consumers before checking applications.
- **Consolidated:** Only the checked use recloses on `1 − 3 = −2`. An unchecked use remains open for nonzero evidence, the zero control cannot reclose, and the unrelated entry is preserved unchanged.

### Conjunction roles (`S-5cd71a77a576b294`)

Criterion `5706b7fe1cde727cfb58dbdea44118b0f5b2b0dc8228d4cc92c6fd3c27b15e30`.

- **Original:** Enumerate all four Boolean pairs for `a && b`. Each controlled factor alone is necessary but not sufficient; together they are necessary and sufficient in this truth table. Keep the proxy (`proxy = a`) unclassified because it never varies independently. Record strength as complete for the fixed Boolean fixture and untested independently for the proxy; those labels are separate from factor roles.
- **Consolidated:** Replay the existing `A → I → F` reopening and evidence requests alongside the role register; the independent square branch is unchanged before and after.

### Three-theorem propagation (`S-5cd71a77a576b294`)

Criterion `61858d0d513731e13c5a03587078ec64460fc8245be814bfbae93ffdc55c0b14`.

- **Original:** Follow reverse dependencies from the narrowed lemma to a direct theorem and its transitive consumer. The third theorem is independent. The transitive use computes `3 − 3 = 0`, so its nonzero condition cannot be discharged for these inputs.
- **Consolidated:** Exactly two theorems reopen. Only the direct use recloses, on an independent calculation of `−2`; report the transitive use and its unsatisfied obligation explicitly.

### Circular edge and revision gate (`S-5cd71a77a576b294`)

Criterion `9117a2b769ff8fdf0e71ee4a8acbf41af090f69f454f5077466519a2906a0ad0`.

- **Original:** Detect the concrete cycle `lemma → checked-use → lemma` with the critical use unsupported. Remove the back edge and hash the exact graph and inputs as serialized by the fixture. The repaired case stays open without a check, with a stale revision, with a wrong finding ID, or when recomputation contradicts a declared successful check. Only the receipt for the repaired fixture, backed by computing `5 − 3 ≠ 0`, closes the synthetic finding locally.
- **Consolidated:** Replay the narrowed shared lemma on the repaired graph. The two affected consumers reopen, the independently checked use recloses, and the other use remains open. Revision matching is not evidence of mathematical validity by itself.

These are fixture-level checks, not external proof checks or proof of any broader theorem. No hardware, benchmark runtime, native compilation, external approval, or ledger closure is established by this replay.
