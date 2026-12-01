# Offline skill-evaluation checks

This companion to `research-skill-evaluation` uses synthetic fixtures only. It does not execute bundle helpers, unpack archives, run models, or launch agents. The checker processes supplied records; `review-ready` means only that the specified toy checks found no blockers. It is not approval or release authority.

Run from the checkout root:

```sh
node --test test/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.test.mjs
```

The pure functions in `skills/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.mjs` are scoped to the input formats below. The test names use prefixes of the frozen acceptance criteria hashes.

## F-011b13b613d03445

| Criterion | Original check | Consolidated check |
| --- | --- | --- |
| `f2113c8d` | A malformed `name` line, missing `assets/missing.md`, and `helper-not-run` are distinct findings even when the supplied archive path list passes. | With the metadata and link repaired, the path pass still coexists with severe wrong output and a not-run helper. Either one alone holds the recommendation. |
| `0c92c1a6` | Three proposals rank by evidence score (higher first), then effort (lower first), then ID for ties. The first eligible proposal is `cheap-strong`. | On the same eight labeled inputs, the declared error rate rises from 1/8 to 3/8. The queue retains the rejection and selects `cheap-weak`, skipping the higher-ranked ineligible entry. A mismatched pilot is rejected as input. |
| `115c9968` | A bank containing a frozen-table request and no near-neighbor control is flagged. Changing only `frozen` to `draft` yields the checked negative. | The report flags the positive-only bank and returns the draft-table case separately as staged for review, `evaluated: false`; it does not alter the inventory. |
| `13a48637` | Three held-out toy rewrites include a one-word variant of a development passage, a change from 7/20 to 7/21, and an accurate restatement of 2/15. | The first is flagged for leakage despite matching counts, the second for a changed denominator, and the third passes both toy checks. Missing counts are unverified. |

The preflight reads only a two-scalar `name`/`description` frontmatter subset and bare local Markdown targets relative to the root `SKILL.md`; the path check is syntax and membership on a supplied list, not archive, YAML, or Markdown validation in general. Helper and behavior statuses are independent supplied observations. The manuscript check compares case-folded ASCII word tokens and a single unsigned `N of D` or `N out of D` count pair per passage. It is not a semantic plagiarism or factuality detector.

## F-4458a1eff1eaf67b

| Criterion | Original check or gap | Consolidated check or gap |
| --- | --- | --- |
| `612c4762` | For the count field, the repeatedly wrong variant is 0/3 correct and agrees on 3/3 repeat pairs. The varying variant is 2/3 correct and agrees on 1/3 pairs. | A separate ambiguous toy abstract has no sealed reference, so correctness stays `reviewer-pending` even where field agreement is unanimous. |
| `1c297303` | **Open.** Need observed, fresh, separate matched arms under the same deadline and ambiguous source; checker tests only supplied record shape. | Need an old arm actually accepting the seeded unsupported citation and an amended arm actually rejecting it while preserving uncertainty. |
| `b6b8f17d` | **Open.** Need a recorded baseline acceptance of the seeded unsupported citation before the amendment and its test; hand-authored orders exercise the gate but are not that history. | Need the actual fresh matched unsupported-citation pressure result, including candidate rejection and retained uncertainty. |
| `c5ff9020` | **Open.** Need a separate observation where the old skill accepts stale data and the amended skill rejects it under an urgent deadline. | Also need the actual matched unsupported-citation pressure result. The checker does not allow a stale-data record to substitute for that result or vice versa. |

Prompt correctness compares each field with a sealed value. Field agreement instead counts exact matches among unordered pairs of repeats with the same declared seed set across variants. Agreement never supplies a missing reference label. The pressure checker validates matching keys, fresh-context declarations, distinct skill revisions and context IDs, chronology, and recorded decisions. A `record-shape-matches` result is not proof of provenance, isolation, or behavior; all pressure records in the tests are fabricated explicitly as toy inputs.
