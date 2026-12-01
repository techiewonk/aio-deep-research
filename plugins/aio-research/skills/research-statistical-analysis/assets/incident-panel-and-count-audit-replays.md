# Local statistical audit recipes

From the checkout root, run the read-only demo with Node.js:

```sh
node skills/research-statistical-analysis/scripts/check-incident-panel-and-count-audit-replays.mjs
```

The command takes no arguments and prints one JSON receipt. All records are fictional: desk incidents, administrative panels, workshop teams and shift counts. The demo does not fit a production model or approve any real decision.

| Receipt | What to check |
| --- | --- |
| `signal` | See [Report composition and exposure](incident-signal-and-exposure.md#report-composition-and-exposure). |
| `panel` | Reuse the [pinned matched-pair design](panel-design-replay.md). The first clean horizon uses four pairs: mean `2.5`, 95% interval `2.5 ± t(3) × sqrt(5/12)`. Its diagnostic, point, interval and rounded table share a run ID and sample digest. The digest commits to the exact pinned fixture, branch, horizon, eligible pair IDs and any prespecified omission. The placebo branch fails its pre-period screen, including after the prespecified drop of `p4`; the failed sensitivity has its own sample digest. At the blocked staggered horizon, the nominated comparisons are already treated or inside their anticipation window. Neither failure produces a results table or causal wording. The clean interval assumes independent, approximately normal pair contrasts in this example; passing the screen does not verify identification. |
| `att`, `lowOverlap` | See [Overlap and ATT](causal-design-acceptance.md#overlap-and-att). |
| `count` | See [Paired count and projection](blocked-count-contrast-handoff.md#paired-count-and-projection). |
| `association` | See [independent validation](keyed-association-and-score-handoff.md#validation-and-pairwise-correlation). |
| `correlation` | See [pairwise correlation](keyed-association-and-score-handoff.md#validation-and-pairwise-correlation). |

## Existing replay checks

- `missing`: See [Frozen fill pooling and shift sensitivity](missing-data-audits.md#frozen-fill-pooling-and-shift-sensitivity). Inspect the original checkout demo with `node skills/research-statistical-analysis/scripts/check-experiment-decision-anomaly-and-pooling-replay.mjs`.
- `diagnostics`: See [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts).

The plant expression and ontology-specific criteria remain open. The administrative count handoff does not replay expression results or plot exports, and this demo produces no ontology-specific comparison or figure.
