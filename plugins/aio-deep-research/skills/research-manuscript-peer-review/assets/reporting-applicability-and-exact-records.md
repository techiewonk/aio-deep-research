# Applicability-aware manuscript review

From the checkout root, run `node --test test/research-manuscript-peer-review/shared-manuscript-crosswalk-and-revision-invalidation.test.mjs`. The shared replay uses a fictional catalog trial and a theoretical catalog draft. It reads no outside records and performs no submission or approval actions.

## Review the reporting excerpt and exact records

### Shared checklist and locator rules

- Pin the checklist separately from the manuscript. Verify that each pin and locator still matches its input before relying on a finding. A pin checks identity, not permission or applicability. If any bytes in a record change, re-review that record and rebuild its locators even if a cited line is unchanged. Do not treat a receipt for old inputs as current.
- Build exact locators with `at(records, record, line)` from a map of record IDs to exact text. The result contains `record`, `sha256` (the digest of the whole record), a one-based `line`, and the exact `quote`.
- Explain each disposition. For present information, locate the supporting text. For absent or missing information, locate the bounded section or tally you inspected and name what was missing. For ambiguous or unclear information, locate the partial statement and name the unresolved detail. Explain why an inapplicable item falls outside scope; follow the chosen checker's rules for when a scope locator is required. These checks record supplied assessments; they do not extract findings or certify compliance with a real standard.

### Catalog trial replay

Use `auditCatalogTrial` in `../scripts/check-reporting-applicability-and-exact-records.mjs` with the held `draft`, `ledger`, and `bibliography` text records and a supplied, SHA-256-pinned JSON `checklistExcerpt`. The excerpt names its version, the fictional `catalog-trial` design, and each item's ID, prompt, and conditionality.

- Give each supplied `present`, `missing`, `unclear`, or `inapplicable` assessment a current draft locator. Only conditional items can be marked `inapplicable`. A `not-recorded` item lacks a disposition; this is not proof that the manuscript omits the information.
- Compare the screened, excluded and included tally with the included node in the supplied transcription. Keep both locators when the counts disagree. This does not inspect a rendered figure.
- Compare the particular estimate with its exact ledger line, including metric ID, displayed value, unit and denominator. A matching value at an unrelated row does not count. Independently inventory draft citation markers against the local bibliography with the existing citation worklist. A declared-value match neither resolves an orphan citekey nor closes a missing item disposition. It does not establish scientific support, validity of the analysis or completeness of the inventory.
- Keep claim, citation, checklist and flow findings separate. A blocker withholds readiness; no blockers means only that these checks identified none. `catalogReceiptStatus` compares input record and checklist pins, not reviewer identity or authority.

For theoretical drafts, use the existing fixed [applicability and critical review gate](applicability-and-critical-review-gate.md). Its partial-detail anchor records uncertain proof coverage without scoring empirical-only criteria. A located critical proof gap with a specific closure check withholds readiness even when the weighted score is high.

The catalog checklist is original fictional test data, not an excerpt of a real reporting standard. The authorized-excerpt case stays open until provenance and permission are established separately. The replay does not verify actual authorization, scientific support, rendering, accessibility or human approval.
