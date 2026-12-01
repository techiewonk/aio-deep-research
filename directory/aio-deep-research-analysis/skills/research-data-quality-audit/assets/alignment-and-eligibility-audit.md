# Audit alignment and eligibility on fictional records

Run the shared fixture from the repository checkout:

```sh
node --test test/research-data-quality-audit/column-drift-retention-and-overlay-audits.test.mjs
```

These opt-in helpers work on small, prepared in-memory inputs. The fixture supplies its own answers. A match does not certify another dataset, permission, an external action, a native format, or scientific support.

## Retest and denominator receipts

- **Profile and retest:** See [pinned column retest](#pinned-column-retest).
- **Stage counts and ranks:** [Stage denominators](denominator-schema-and-score-audit.md#observation-and-schema-checks) and [within-account rank](denominator-schema-and-score-audit.md#within-account-rank) are separate checks.
- **Retention matrix:** [Observed horizon retention](denominator-schema-and-score-audit.md#observed-horizon-retention) retains the classifier and denominator gates when follow-up is incomplete.

### Pinned column retest

Pin the source profile release, categorical allowlist, and mean-shift threshold before inspecting or repairing the candidate. `auditColumn` compares the candidate's `quantity` mean with the pinned mean; an absolute gap strictly greater than the threshold is a flag. The mean check does not detect every distribution change. Rerun each failed rule on the repaired records with the same profile. Close a finding only on an observed pass; an incomplete rerun stays open (`retest-indeterminate`).

## Shape and measurement receipts

- **Named matrices:** See [ordered matrix layer fidelity](#ordered-matrix-layer-fidelity).
- **Toy pixel intensity:** See [toy pixel intensity](#toy-pixel-intensity).
- **Toy grids:** [Affine control point](grid-unit-and-coverage-checks.md#affine-control-point). The independent target/source control is not a full overlay.

### Ordered matrix layer fidelity

Keep a separate expected manifest of ordered sample IDs, ordered feature IDs, and named layer values. Compare the JSON reload to that manifest. An unchanged shape doesn't excuse swapped labels, and a named layer must match both dimensions and values. The fixture counts occupied cells on invented exercise sheets; it is not a backed or native H5AD check. The [ordered-layer replay](matrix-label-and-offset-snapshot-replays.md) compares `compareLayer` against pinned expectations: original JSON cases isolate row/column permutations, short layers and equal-shaped value mismatches; a separate consolidated case uses a non-contiguous, reordered selection with independently specified IDs and values. These are reload/selection observations, not the matrix diagnostic or proof of a native round trip or backed slice.

### Toy pixel intensity

Record each region and the background rectangle as zero-based `(x, y, width, height)` with the declared clipping ceiling. Subtract the background mean from each usable region mean. A region containing a ceiling pixel keeps its locator but has no quantitative value. This is an invented pixel-array test, not a laboratory or biological measurement procedure.

## Limits

Native H5AD and FCS, compound and clinical rules, and biodiversity occurrence conformance are not demonstrated here. Keep those findings open; a generic analogue cannot certify the missing format or domain contract.
