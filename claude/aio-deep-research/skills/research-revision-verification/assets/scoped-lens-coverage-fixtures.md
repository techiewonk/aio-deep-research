# Scoped lens coverage fixtures

A clean lens is not a clean review. Keep the status of each declared path batch separate from reviewer availability and from the disposition of a finding. These fixtures use only synthetic local text and JSON, not candidate code.

From the source checkout root, run:

```sh
node --test test/research-revision-verification/scoped-lens-coverage-fixtures.test.mjs
```

## Expected results

| Replay | Expected result |
| --- | --- |
| Missing batch and changed candidate | Two required batches block: one has no receipt (`missing-path-batch`), and the other's unchanged receipt cites old bytes (`stale-read`). |
| Consolidated coverage replay | The same required failures block. A third, optional lens is explicitly `optional-skipped` with a reason and no reads. After fresh receipts cover both required batches, the optional skip remains and does not block the scoped check. |
| Calculation dissent | An exact-text calculation check exposes an incorrect rate. A second reviewer records an opposing interpretation. Both observations survive; the unavailable protocol lens has no scoped receipt and does not count as a review. |
| Accessibility and numerical checks | Missing alternative text is a finding. Recomputed group totals support a separate current numerical pass. The methods lens is unavailable, not passed or explicitly skipped. |
| Table schema and package review | The table omits the column required by the bundled reader contract. Both lens observations remain, and the fixture groups them under one issue with one owner. The optional cover-note lens is separately skipped. |
| Incomplete methods round | Only one of two requested lenses responds. The analysis objection stays visible and an unavailable methods response does not count toward a complete round. |
| Verified regression and speculative concern | The summary and component tally demonstrate an incorrect count. A representativeness concern remains speculative, regardless of its possible impact. Independent replay is recorded as unavailable; the fixture's arithmetic check is not that replay. |

## Interpreting the evidence

The scoped checker rehashes the exact bytes cited by each receipt; it does not check the substance of the receipt. A missing required receipt blocks the scoped check, but does not explain why the lens was not run. The context checker preserves a separate, revision-pinned unavailable response with no observations. Its successful exit means the record was checked, not that the review round is complete.

The tests assert the synthetic arithmetic and text observations and group duplicate observations by issue ID in the fixture. They do not add a production findings schema, deduplication workflow, or reviewer orchestration. Record hashes cover the exact JSON supplied to each checker; artifact hashes cover the cited files separately. A current pin does not authenticate reviewer identity or independence, close a finding, or authorize a handoff or release.
