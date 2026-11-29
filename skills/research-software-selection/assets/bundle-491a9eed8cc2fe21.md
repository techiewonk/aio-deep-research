# Offline software-selection decisions

Use these examples to review supplied fictional records. The helpers do not run candidate software, look up licenses or benchmarks, resolve evidence locators, or grant deployment permission. A record marked eligible or shortlisted merits review, not adoption. The fixtures use invented costs, timestamps, training sources and observations.

## Debugging leads

Use `checkVersionMatchedDebugEvidence` in `scripts/check-version-matched-debug-evidence.mjs`. Record the target tool, version, revision and platform; keep source authority separate from relevance. An obsolete note quoting the same error and a newer guide for another platform both remain unverified. A community note matching the full pin can be retained with its source locator. Only attach proof for the exact note and fixture, with a separate receipt locator and a matching known answer. In the checkout test the known answer comes from counting nonempty tokens in a toy string; it says nothing about another tool or environment.

## Adoption and rollback

Call `adoptionDecision` in `scripts/check-bundle-491a9eed8cc2fe21.mjs` with the owner, cost ceiling in fictional credits, key-error ceiling, per-case fidelity floor, uncertainty note and two pinned tools. Compare the same case IDs. Each carries fidelity, key-error and unsafe-override observations. For example, under a 20-credit ceiling a 9-credit fallback with 85% fidelity misses a 90% floor even if the 18-credit primary clears it. Two unsafe overrides still trigger manual review when average fidelity is 100%. Advisory-only is a proposed mode; neither option is enabled. Reconsider only after the owner reviews both pins on the same cases with complete evidence and all gates met.

## Alternatives and weighting

Call `alternativesDecision` with a timestamped frozen rubric, a declared alternate weighting and three proposals. Keep each timestamp and receipt; label incumbent exposure before scoring. Exclude exposed or unknown-independence proposals from both rankings. In the sample the two eligible proposals score `[95, 50]` and `[60, 90]`; changing `[75, 25]` to `[25, 75]` promotes the runner-up. No winner is reported for a tie or fewer than two eligible proposals. Distinct timestamps and receipt labels do not prove actual independent generation.

## Pinned suitability

Call `suitabilityDecision` with a device, toy license allowlist, quality floor, two pinned candidates and benchmark rows. Tie each result to artifact **and** revision, recording scope and locator beside the revision's training source. A missing benchmark leaves quality unknown; it is not zero. A known incompatible license rejects the candidate even with missing quality. A measured zero fails a positive floor without becoming unknown. An external-validation claim backed only by internal results is unsupported even if a different revision has an external result. A recorded scope label is not independent validation.

From the checkout root, run `node --test test/bundle-491a9eed8cc2fe21.test.mjs test/version-matched-debug-evidence.test.mjs`.
