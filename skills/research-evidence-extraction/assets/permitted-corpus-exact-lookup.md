# Permitted corpus exact lookup

Run this offline fixture from the `research-evidence-extraction` skill directory with Node.js 22 or later:

```sh
node scripts/check-permitted-corpus-exact-lookup.mjs
```

The script builds two in-memory revisions of the same fictional corpus and prints a JSON receipt for each, followed by a comparison. It accepts no input files. Only two documents contribute text: `LANTERN-MAP` page 2 and `LANTERN-NOTES` under the `Route` heading. SHA-256 pins cover the exact UTF-8 passage text, with no normalization or added newline. If a pinned passage changes unexpectedly, the replay stops without issuing a receipt.

`LANTERN-RESTRICTED` appears only as an excluded identifier: the fixture has no payload for it and skips it before requesting text. A separate simulated extraction of `LANTERN-MAP` page 3 fails. The receipt keeps the failed locator separate from the successful page, the permission exclusion, and the ranked hits. A miss cannot rule out a hit on the failed page.

The query `paper lanterns` uses case-sensitive literal matching. Rank passages by the number of non-overlapping matches, breaking ties by document ID. Each hit records its exact passage, locator, text digest, and zero-based UTF-16 match starts.

| Index | Rank 1 | Rank 2 |
| --- | --- | --- |
| Baseline | `LANTERN-MAP`, page 2 (2 matches) | `LANTERN-NOTES`, `Route` (1 match) |
| Changed | `LANTERN-NOTES`, `Route` (3 matches) | `LANTERN-MAP`, page 2 (2 matches) |

Only the pinned `Route` passage changes. The index revision hashes the ranking method and ordered indexed IDs, locators, and text digests. The revised index has valid ranks of its own, but the receipt marks the old rank comparison `stale` with reason `index-revision-changed`. The rank reversal is not a change in relevance on a fixed index.

This replay does not parse files, authorize access to real sources, assess coverage, or establish that a hit supports a claim.

## Scoped passage and citation checks

Check the caller's trusted collection allowlist before inspecting item metadata or requesting any payload. For a saved catalog/index binding, require the current source and page revisions, then verify the exact passage digest before searching. Keep `unindexed`, `stale`, `unavailable` and `searched` distinct. This replay returns the first case-sensitive literal match per passage with UTF-16 offsets; it is not the ranked match-count fixture above. Same-title external metadata does not replace an indexed record.

For opposing notes, retain both exact quotes, their versioned locators and pins. Compare the answer against the **typed reading attached to its exact citation**, not against the rank or an agreeing but uncited note. A reversed citation stays reversed. The typed reading is supplied by the caller; this check does not infer a reading, decide entailment, authorize acquisition or transfer, or establish corpus completeness.
