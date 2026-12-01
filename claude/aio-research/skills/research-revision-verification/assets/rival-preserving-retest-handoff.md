# Hand off a retest without closing its rival

Keep the proposed next observation and the competing explanations in the same handoff.

## Single factor retest and open rival

For `7b5c25`, call `retestHandoff({ observation, hypotheses, candidates })`. Supply two explanations with `{ id, factor, rationale }` in priority order and up to eight candidates in selection order. A candidate names distinct factors in `changes` and `holds`, a `measure`, two predicted outcomes in hypothesis order, and an `observed` result or `null`. The helper records the first eligible check with different predictions. A newer ledger snapshot narrows the difference with the counting unit held fixed, which is consistent with stale data in the fixture. Keep unit mismatch open because no unit-change check ran. A contrasted prediction is not a validated causal explanation.

The first offered comparison predicts the same narrowing under both explanations; do not select it. When the discriminating check has no observed result, stale data stays `open-awaiting-result`, while the counting-unit hypothesis remains `open-untested`. When no discriminating check is available, both stay open and untested.
