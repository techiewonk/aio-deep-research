# Held alternative frontier

Use this local comparison when you need to show why one synthetic alternative dominates another or why an alternative must stay unresolved. The receipt supplements the R03 handoff; it does not rerank the shortlist, choose a fallback, or change the proposed R04 check.

## Compare objective vectors

From the skill directory, run this example in a POSIX shell with Node.js 22 or later:

```sh
node --input-type=module <<'JS'
import { dominanceLedger } from './scripts/check-held-alternative-frontier.mjs';

const proposals = [
  { id: 'a', cost: 2, coverage: 5 },
  { id: 'b', cost: 3, coverage: 5 },
  { id: 'c', cost: 3, coverage: 5 },
  { id: 'd', cost: 2, coverage: null },
];
console.log(JSON.stringify(dominanceLedger(proposals), null, 2));
JS
```

Provide 1–5 rows with unique lowercase IDs (letters, digits, or hyphens; start with a letter or digit; at most 64 characters). Use the same units across all rows for each objective. Minimize `cost` and maximize `coverage`. Scores must be finite nonnegative numbers or explicit `null` for unknown values. Zero is a known value, not a placeholder for missing data.

The ledger lists each pair once. A dominator is no worse on either objective and strictly better on at least one; the `strictWitness` records the objective, direction, and compared values. Here `a` dominates `b` and `c` on cost, `b` and `c` tie, and `a` versus `d` is unresolved because coverage is missing. A complete pair with an advantage on each side is a tradeoff, not a tie.

## Filter before confirming frontier membership

Import `feasibilityFrontier` from the same module and call `feasibilityFrontier(handoff, proposals)`. Use the unedited receipt directly produced by `scripts/check-handoff.mjs` from a synthetic declaration. Supply exactly one score row per handoff option, with its matching `id` and `revision`. The helper excludes blocked options before pairwise comparison and reports their declared blockers separately.

A `dominated` row has a known eligible dominator in the ledger. An `unresolved` row has no known dominator but another eligible option has not been ruled out by the observed objectives; the direction matters. For example, an option with unknown coverage and strictly higher cost cannot dominate a cheaper option, but it might dominate a more expensive one. The comparison itself stays unresolved. Only rows with neither a known nor an unresolved competing dominator are `confirmed`, including complete ties if no other eligible alternative can dominate them.

`confirmed` means nondominated under the supplied local declarations and scores, not permission to act or verified real-world feasibility. The returned `inputSha256` identifies the handoff declaration, not the objective scores or their provenance. Keep the exact score rows with the receipt. Neither helper reads evidence references, grants access, or verifies an owner's authority.
