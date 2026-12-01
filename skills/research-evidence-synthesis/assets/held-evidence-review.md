# Review evidence before carrying it into a decision

Use these checks on reviewed, held records. They preserve where a statement came from and identify when the evidence cannot support a comparison, interpretation, or recommendation. The examples use an invented reading-room program. The checks do not fetch evidence, grant permission, appraise sources, or execute recommendations.

## Replay a scenario comparison

From the checkout root, start `node --experimental-repl-await` (or a current Node REPL with top-level `await` support) and enter:

```js
const { scenarioComparison } = await import('./skills/research-evidence-synthesis/scripts/check-independent-coverage-and-synthesis-readiness.mjs');
scenarioComparison(
  [{ id: 'register', ref: 'tally:r1:desk-total', window: 'week 1', hoursChange: 0, headcountChange: 0 }],
  [
    { id: 'optional', horizon: 'quarter 1', assumption: 'Optional sign-in template', exposureByGroup: [{ group: 'desk', share: 0.8 }] },
    { id: 'standard', horizon: 'quarter 1', assumption: 'Standard sign-in template', exposureByGroup: [{ group: 'desk', share: 0.95 }] }
  ]
);
```

The register records unchanged headcount; the two scenarios model high task exposure. Neither establishes job displacement. The existing comparator keeps the observed and modeled windows apart and returns no displacement conclusion.

## Work with held passages

In the same REPL, import the other checks:

```js
const checks = await import('./skills/research-evidence-synthesis/scripts/check-held-evidence-review.mjs');
```

A passage takes `{ source, line, quote }`; the source takes `{ sourceId, version, sha256, text }`. Supply the lowercase SHA-256 digest of the full UTF-8 text, a one-based line number, and the exact line. The existing reading ledger checks the digest and locator. An exact quote does not verify that a proposed interpretation or paraphrase is sound.

- **`closeReading({ readings, laterContext })`**: Supply two `{ id, year, passage, inference }` readings anchored to different lines or sources, then `{ year, passage, proposedInference }` from a separate source later than both readings. For example, a charter promises access to all readers but also requires names on a roll. Keep both readings. A later handbook's definition of open access cannot, by itself, resolve what the charter originally meant.
- **`detailCoverage({ details })`**: Make a row for each decision-critical detail, with `{ id, category, source, summary }`. Cover `adverse-finding`, `exposure-boundary`, and `dependency`. The source and summary carry their own exact locators. If the detail does not survive, pass `summary: null` and explain why in `omissionReason`. A faithful paraphrase is enough; matching wording is not required. Have a reviewer check that the paraphrase retains the consequence, boundary, or dependency.
- **`capabilityBrief({ claim, excerpts, proposedRecommendation })`**: For each excerpt, supply `{ id, sourceClass, stance, passage }`. If a held `public-manual` and separate `fixture-authorized-note` oppose each other (`supports` vs. `opposes`), preserve both citations and withhold the dependent recommendation. The fixture class names do not constitute permission for actual notes.
- **`policyBrief({ windows, targetScope, excerpts, proposedRecommendation, unresolvedCheck })`**: Supply an ordinance, news account and incomplete local dataset. Each excerpt has `{ id, sourceClass, authority, stance, scope, on, windowId, passage }`; classes are `ordinance`, `news-account`, `local-dataset`, and stances are `context`, `supports`, `opposes`. Declare the attempted scope and windows with `{ id, start, end, channel, status }`, ISO dates, and `supplied` or `missing` status. The existing scoped brief selects directly opposing in-scope accounts as the strongest alternatives; it does not rank ties. The handoff adds source authority, discrepancy links, a stopping reason, and a proposed next step bounded to the target scope. Record which missing check could reverse the proposal. Do not infer a population effect from the supplied windows.

## Compare tables and adjudicate evidence

- **`publishedComparison({ tables, contrasts })`**: Supply two versioned tables (`{ id, version, rows }`) and proposed row pairs (`{ id, leftId, rightId }`). Each row has `{ id, label, locator, definitionStatus, sparse, count }`, with `definitionStatus` of `single` or `merged`. Set `count: null` when the publication does not disclose it, and mark sparseness only if the source reports it. Withhold affected contrasts. A repeated label does not prove equivalent definitions; a merged label does not license splitting its count.
- **`confidenceLedger({ prior, sources, findings, propositions })`**: Use reviewed source lineage and scoped findings as for the existing `adjudicate` check. Bind the prior with `{ revision, claimId, rating: 'moderate', rationale }`. This narrow transition covers two supporting reports with a declared shared basis and a separate same-scope contradiction. Keep every locator, count the twins as one contribution, and lower confidence with a written rationale rather than averaging scores. A declared separate basis and cohort are not a verification of real-world independence. Other confidence transitions need separate review.

Clinical reference reconciliation remains open. Fictional administrative records do not validate annotation grades, clinical supersession, assay context, or interaction coverage. No native reference source, real permission, or human decision was checked.
