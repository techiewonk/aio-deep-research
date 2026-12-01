# Refinement, boundaries, and interface review

Use this companion when passing research code is being simplified, a dependency or ownership boundary changes, or a public interface changes. Start with the parent skill's exact-scope findings and closure checks and `research-code-testing`'s frozen fixture contract. Keep the original assertions as the behavior-preserving baseline; a revised assertion does not supersede it by itself. Apply the following lenses only where the change calls for them.

## Rank behavior-preserving refinements

1. State the goal. For each new adapter, wrapper or dependency, ask in order whether it can be omitted, replaced by a canonical project helper, or replaced by a standard-library/platform equivalent. Explain the added surface and the simpler option. Check equivalence rather than assuming it: shared parsing can coexist with a caller-specific validation rule; removing a retry layer must not remove a required attempt cap.
2. Inventory the canonical owner and every traced old importer and indirect consumer, including consumers of a hidden default. Compare both pinned interfaces and record what the search did not cover. An unrelated adapter with no consumer in the inspected scope is a provisional omission, not proof of universal non-use. Keep retirement open until the reference artifact replay and unchanged behavior checks for known consumers pass; a lingering old importer must be handled, not silently dropped.
3. For passing code, rank demonstrated correctness or duplicate rule ownership ahead of optional error polish. Explain concrete tradeoffs across duplication, complexity, architectural fit and error handling. E.g., unify competing eligibility thresholds under the approved inclusive rule and replay the exact threshold sample; defer cosmetic wrapping. Count repeated scans from code separately from runtime, which remains unmeasured without a benchmark.
4. Replay the original numeric precision, rejected input (malformed and domain-specific), limits and seeded artifact values/schema that are material to the proposed simplification. Record each old invariant as preserved, failed, or not run. A weaker test, changed scope, or missing consumer check keeps acceptance open. Handle intentional behavior changes separately with explicit rationale and a reviewed contract change.

## Tie boundaries to current decisions

Record each changed import as importer → imported module, exact location, and the current accepted decision's ID, location and rule text. For a repository dependency check, evaluate allowed and prohibited directions explicitly; an allowed-edge control should pass without masking prohibited edges. In a read-only ingestion layer, an import into a writer can violate an accepted rule even when no write has been observed. For ownership changes, cite all competing owners and the approved single-owner rule; rank demonstrated inconsistent results ahead of unverified risks. Dynamic, ambiguous or undocumented edges remain unknown, not conformant. Static checks do not establish runtime completeness.

## Compare pinned interface promises

Compare the before and after contracts at exact revisions and field locations. Look beyond shape: required properties, units, defaults and meanings all matter. Removing a promised field or changing seconds to milliseconds at the same numeric key is breaking. Identify consumers that rely on each changed promise, e.g. a notebook whose old calculation assumes seconds. Include a migration fixture showing that the updated calculation recovers the old meaning. Keep unknown clients visible even when every known fixture passes; a synthetic witness is not evidence of an actual migration.

## Checkout replay

From the checkout root run `node --test test/research-code-review/scripts/check-refinement-boundaries-and-interface-promises.test.mjs`. This is one fictional classroom-supply scenario. It tests the review logic against explicit model inputs, not a repository-wide import scanner, OpenAPI linter, real client inventory, benchmark, or release gate. Use actual observations at the exact artifact revision when applying these lenses. Upstream references remain in the private frozen audit, not in the checkout example.
