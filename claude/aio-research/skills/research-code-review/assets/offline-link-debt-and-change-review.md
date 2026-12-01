# Offline review checks for links, debt, and change impact

Use this R29 supplement with the parent skill's exact-scope review. The examples use a fictional library cart summary and supplied records. They check review logic, not a real package layout, live host, checkout state, owner decision, runtime check, or scientific result.

## Resolve local documentation destinations

Give `auditLocalLinks` an exact package-relative source path, its text, an exact-case file inventory, and optional title-to-path declarations. The bounded syntax is one inline Markdown link or one `[[Title]]` reference on its own line. Inline relative destinations resolve from the source directory. An exact spelling passes; a case-fold-only match reports `wrong-case` and suggests the exact relative spelling. Paths absent from the inventory are `missing`; destinations outside the package are flagged. The report includes a one-based source line. Multiple existing paths with the same declared title are ambiguous: offer every exact relative reference and let the author choose. A declared but removed file supplies no replacement. Other Markdown constructs, encoded paths, fragment checks, and remote destinations are outside this replay. The helper neither opens destinations nor changes source text.

## Carry a reproducibility debt register across revisions

Provide two comparable snapshots with distinct revision identifiers. Assign one stable ID per underlying cause and retain each symptom ID and locator as well as each affected consumer and its locator. Keep the prior record for persistent debt. Report newly observed debt separately, and leave an item absent from the new snapshot open unless one current, passing, located record matches its declared retirement assertion. Absence from an inventory on its own proves nothing.

Rank remaining debt by effect on reproducibility (blocker, risk, then cosmetic), then by the number of **distinct** located consumers. Record the impact rationale and locator. Do not increase priority for duplicate reports of the same underlying issue. Keep an effort estimate with its basis or `null` for unknown; an estimate is not measurement. In the example an unpinned shuffle and divergent denominators outrank formatting. A shared cache is one liability with three linked symptoms, not three liabilities.

## Compare mock declarations and changed surfaces

- `lintMockManifests` compares both declarations with an explicit read-only requirement and named field types. Report the host ID, field, expected value and supplied value. An absent capability or incompatible declared type says nothing about a running host.
- For a renamed interface or alias, record before and after sites, the located consumer, an alternative that omits the change or reuses an existing path, and a rollback trigger and restoration plan. A current assertion on the new spelling cannot substitute for exercising the old one. Require a current value assertion for a public field claimed unchanged. Reuse the existing scoped consumer coverage check with assertion-specific fixture records; do not infer coverage from a general pass.
- Compare proposed work to the charter at the **base** revision. A reporting feature added to a parser-only change cannot authorize itself by editing the exception list. Flag the need for a separate decision tied to the exact proposal and base, and validate that decision independently even if a separate record is present. No authorization follows from the replay.

## Retain work and keep uncovered criteria open

For supplied checkout snapshots, retain each row marked dirty or unmerged and say why. The helper does not inspect or modify a repository. Reuse the change-packet replay to record only closures backed by current, matching evidence and show that an unrun manual check remains unrun. Reuse the invariant replay for the skipped sole exclusion assertion and the absent return-type assertion; other successful checks do not cover either.

From the checkout root, run the shared acceptance fixture and the existing invariant fixture:

```sh
node --test test/research-code-review/offline-link-debt-and-change-review.test.mjs test/research-code-review/scripts/check-revision-pinned-change-impact-and-coverage.test.mjs
```
