# Synthetic model-evaluation replays

Use these offline checks to inspect denominator changes, label and feature timing, token normalization, or retrieval and answer support. The inputs are invented predictions, event logs, token probabilities, clauses, and frozen rankings. No model, tokenizer service, external benchmark, or provider runs. The packet ID `B-7eceb71ff34dd1f6` identifies the acceptance scope, not evidence for a real dataset or model.

From the checkout root:

```sh
node --test test/research-model-evaluation/scripts/check-frozen-retrieval-ranking-replay.test.mjs test/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.test.mjs
node skills/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.mjs
```

Pass a replay name from below to the second command to print the exact JSON as well as its digest. The SHA-256 is over the UTF-8 bytes of the compact `JSON.stringify` result, without the printed newline. Floating-point intervals and perplexities are asserted with a tolerance; the digest pins the exact output of the local run.

## Subgroups and time-anchored labels

- **`627c3082` — `replaySmallSubgroup`**: Inspect the two prespecified groups at a floor of three observed positives. A has 3 true positives out of 4 observed positives (6 records); Wilson 95% bounds are approximately 0.301–0.954. B has 1 true positive out of 1 observed positive (2 records); its true-positive rate and interval are withheld as unevaluable. The count, numerator, denominator, definition, and reason remain visible. The floor is a fixture rule, not a general sample-size recommendation. No deployment verdict is inferred. Output SHA-256: `dcd23c02816bf1541fc109a3f075364215a7ed5b947e4cd76d059f2f325701d3`.
- **`b147f222` — `replayZeroPositives`**: Compare A's 4 selected out of 6 with B's 1 out of 3: selection-rate difference is 1/3. B has no observed positives, so the A-minus-B true-positive-rate difference is undefined, not zero. These are different denominators; the selection-rate result is not an equal-opportunity or general fairness conclusion. Output SHA-256: `d9aa6353aee3fd1a3b1765200c205f46f2efaf5d862f7fac4cff2d340ad0fcb8`.
- **`420d163b` — `replayPostOutcome`**: At prediction time 5, retain L1's timely interaction, not its interaction after dropout. With horizon 10, the eligible set has one dropout, one observed non-dropout, and one censored learner. L2's follow-up ends before the horizon, so it contributes to neither observed label. Output SHA-256: `ef9a9a1234dccc9f91b6fc15efcc9daec00434773b22d4793ee5d3ce3d71a249`.
- **`81d24286` — `replayDefinitionChange`**: Feature occurrence must fall between enrollment and cutoff, be available by cutoff, and precede any recorded dropout. The post-cutoff and pre-enrollment events are rejected, as is an on-cutoff event arriving late. Narrow the earliest enrollment from time 0 to 1 and reconcile 4 records as 3 eligible + 1 excluded before, 2 eligible + 2 excluded after. L3 moves out of the eligible cohort; L2 stays censored rather than becoming an observed non-event. Output SHA-256: `edffefa053e2ebacbb7b804f1aafb789aa20320386b11ad3f67387fcb9d3eddd`.

## Release semantics, tokenization, and retrieval

- **`8596ddec` — `replayEventRelease`**: Re-evaluate the same log when `preview` stops qualifying as enrollment. Check the swapped occurrence/availability order and reject the other pre-enrollment and post-cutoff interactions. Eligibility changes from 3 to 2 with an explicit L3 exclusion; L2 stays censored. Inspect the `verification` record separately from `hypothesisRanking`: the latter orders two proposed explanations by illustrative cost to falsify, and verifies neither explanation. Output SHA-256: `a83709dc63ba164e11a7965b239c0a3a0cab2efcce713047e6fe39417b9d4b7b`.
- **`4e85635f` — `replayTokenPerplexity`**: Use identical text `abab`, identity normalization, and no boundary tokens. The pair and character segmentations have 2 and 4 scored tokens with the same product of supplied probabilities, 1/16. `exp(total natural-log loss / scored tokens)` yields 4 and 2; these are not fixed-tokenization performance results. Output SHA-256: `07752c9b15976acd410a6665edc82da57c6efa5cc1767fd45f5049e54d246eec`.
- **`5a2b59d6` — `replayClauseRetrieval`**: Check three queries at k=2. Recall is 1/2, 1, and 1, with lantern clause `L2` missing from the top two. Separately, 2 of 3 answers are supported: the mat answer quotes its labeled passage; the tray answer contradicts its cited passage despite full recall. The lantern answer has support for what it states, not completeness. Output SHA-256: `1cfae49cc847ed7caeac086b086f29d6f6e69182871857d490c7988562161c74`.
- **`5bae141e` — `replayClauseRetrieval`**: Inspect the whole-document split: all clauses of the three fictional agreements are held out from the unrelated development document. Check each query's gold clauses against its held-out document, and recompute recall from ranked and gold clause IDs without using answer judgments. The same output retains the `L2` miss and separate answer-support count; both retrieval criteria inspect the same replay bytes. Output SHA-256: `1cfae49cc847ed7caeac086b086f29d6f6e69182871857d490c7988562161c74`.

Treat these checks as synthetic demonstrations only. They neither establish real-world fairness or causal explanations nor verify semantic faithfulness beyond the exact-quote rule used here.
