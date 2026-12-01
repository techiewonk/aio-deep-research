# Selected pilot direction trace

Toy question: What changes clue use on the same paper puzzle? In the [frozen pool example](frozen-ideation-pool-and-dissent.md), `ink` changes the intervention, `returns` changes the measurement, and `turn-shape` transfers a cue convention. Register all three, together with the other candidates, before any assessment. Keep the conventional baseline and both distinct alternatives in the history even after a choice.

1. Replay the whole frozen pool. Keep `ocean-lettering` and `extra-glances` as renamed duplicates, not untestable ideas. Keep `felt-echo` as untestable because it has no observation plan, not because it repeats a mechanism. Keep the `mono-spacing` veto separately from its assessment.
2. Record the toy choice separately from the assessment and discussion hold. In this example it names `returns` because it adds a separate endpoint without replacing total task time. The original hold remains a hold; neither a score nor the hold creates a selection. Bind the choice to the exact replay and exact variant, not its label or category alone.
3. Carry the selected variant's observation plan and both input records (`color-second` and `lookup-trace`) into the receipt. Keep the unresolved dissent: returns might reflect confusion as well as difficulty finding the clue. Selection does not resolve that objection.

```json
{
  "kind": "toy-pilot-choice",
  "replaySha256": "5e9b36f2b5d22475e314c2ac6dfa6695c0285056e88c69a4862d888c066619fe",
  "optionId": "returns",
  "optionSha256": "f4e8e0d83e7484d6e1551330a6702dcab6adbbdf1a3a63f27ba5655c6fb61c7c",
  "reason": "Keep total task time and add clue returns as a separate endpoint."
}
```

Import `checkSelectedPilotDirectionTrace(pool, choice)` from `scripts/check-selected-pilot-direction-trace.mjs` and pass the parsed JSON blocks from the frozen pool example and this page, respectively. This bounded checker requires the pinned first-party replay. The SHA-256 values cover the parsed objects serialized with `JSON.stringify` in field order, not the Markdown bytes. The receipt contains the full history, review and explicit selection, or the checker throws. The pins detect changes against this fixture; they do not authenticate a person or an approval. This is a synthetic trace only: no real direction is chosen, no authorization is granted, and no pilot is scheduled. It does not establish novelty or test whether the measure works.
