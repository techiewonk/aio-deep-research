# Receipts for held evidence

Use these checks on material already held and permitted for the task. The accompanying ES module (`scripts/check-scoped-evidence-and-locator-receipts.mjs`, relative to the skill directory) transforms in-memory records. It does not open files, call services, determine permissions, or verify that a claim follows from a located passage. The examples use fictional school and administrative records.

## Gate local passages before reading

Use the existing permitted-corpus exact lookup for pinned literal matching and rank comparisons. When a held index may lag the current catalog, pass `retrieveHeld` a scoped collection allowlist, catalog, index snapshot, and local read callback. Each index binding names collection, item, source revision, page, page revision, and passage SHA-256. Check scope before inspecting item metadata and check both revisions before reading the passage. Verify the digest before searching the text. The receipt keeps `unindexed`, `stale`, `unavailable`, and `searched` distinct. A search reports the first case-sensitive literal match per passage with UTF-16 offsets; it does not claim corpus completeness. Supplied external metadata remains separate even when titles coincide. No external retrieval or transfer is performed by the helper.

## Measure disagreement only on held reference samples

Start with the skill's document-to-page handoff. Pass an ordered page inventory to `heldOcr`, including the expected pages that have no transcription. For each available sample keep the page and region, language, raw transcription, separate reference revision and text, and any correction. Use an independent reference sample, not the correction produced from the transcription. Compute disagreement per language as summed Unicode-code-point edit distance divided by summed reference characters; a zero denominator leaves the rate unknown. Do not normalize away accents or score corrected text instead of raw text. Resume at the first unavailable page in the supplied order. Undocumented regions stay unavailable; partial samples do not make a page fully read. The fixture checks held strings, not scan extraction or OCR performance.

## Separate document history from a decision

For `datedLedger`, use verified, zero-padded `YYYY-MM-DD` dates. Select a unique provision in the requested jurisdiction using an inclusive effective start and exclusive end. Keep the provision and amendment locator, dated opinion treatment, and inaccessible docket separate. A previously controlling decision is not currently binding merely because it appears in the ledger; a persuasive decision cannot fill a coverage gap. Leave applicability to qualified review.

For a staged disclosure, reuse numbered feature locators and the owner skill's exact-span convention. `limitationMatrix` checks a supplied candidate link against the held source, revision, locator, SHA-256 and zero-based, end-exclusive Unicode-code-point offsets. Keep unresolved limitations as rows with no passage. A located excerpt records the proposed link, not a legal conclusion. Neither workflow files or publishes anything.

## Keep distinct locators for conflicting observations

Reuse the held transcript citation pattern for quotations and timing. In `locatorReceipt`, record separate versioned locators for slide assets and notes, figure panels and captions, or transcript and frame intervals (milliseconds, end exclusive). Keep unresolved states (`missing`, `uninspected`, `unmatched`) separate and do not give them an observed value. Compare only explicitly paired, commensurable observations. Attach a caption-only limit to the comparison and state the narrower takeaway separately from the retained observations. Keep commentary distinct from commentary-independent inference. This interface consumes manual locator records; it does not render, parse, or inspect a deck, PDF, or recording.

## Open scope

- Human association and variant-specific reconciliation remain open: the permitted administrative fixtures do not evidence those domain contracts.
- Native PDF outline and region search remains open: the existing native page-text handoff does not resolve PDF outlines or bind hits to both visible columns. A manual locator table would not demonstrate that behavior.

## Checkout replay

From the repository root, run `node --test test/research-evidence-extraction/scripts/check-scoped-evidence-and-locator-receipts.test.mjs`. The check exercises held record handling only. It does not establish real access permissions, human or scientific findings, or a searchable PDF outline and layout index.
