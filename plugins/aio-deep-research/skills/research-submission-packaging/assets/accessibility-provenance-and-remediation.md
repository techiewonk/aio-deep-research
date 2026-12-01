# Accessibility evidence provenance and remediation

Use this procedure to distinguish observed PDF structure, recorded findings, proposed fixes, and checks that never ran. It is not a conformance or release gate.

## Compare PDF exports separately

Keep the artifact SHA-256, native template revision, page and element locator, rule, and inspection method with each finding. Inspect known synthetic PDFs with an explicitly selected local installation of `pdfinfo -struct-text`; retain the tool version and observed tag/text. Do not auto-discover tools or feed this exercise downloaded or production PDFs. For each document, use its own plan and artifact-bound receipts with [the revision checker](../scripts/check-document-accessibility-retest.mjs). Group findings by shared template revision and demonstrated defect **after** preserving their individual finding IDs and locators. Similar symptoms alone do not establish a shared template cause.

The one-page exercise found `P` around “North logs” and “South logs,” both from the same synthetic heading template. These are two findings at separate locators. The independent table fixture had `Table → TR → TD` for its intended `Day` header and no `TH`. Only the fresh North export showed `H1` around its title; only the North finding resolved. The South and table findings stayed open. This observed tag structure, not reading order, header associations in assistive technology, or keyboard behavior.

For coverage, count completed planned checks separately from deduplicated findings. The existing fictional lantern receipt exercise reconciles four of ten checks: one pass, three failures, five not-run and one scan-failed. Two heading observations become one finding; the critical `#open-map` keyboard blocker stays separate. Those are modeled receipts, not a performed keyboard task. Neither missing checks nor scanner errors are passes.

## Replay saved evidence or export remediation

Run [the provenance checker](../scripts/check-accessibility-provenance-and-remediation.mjs) with an installed Node executable:

```text
node scripts/check-accessibility-provenance-and-remediation.mjs FIXTURE_DIR RETAINED_MANIFEST_SHA256
```

Run from the skill directory or use the script's absolute path. Use a quiescent local fixture directory: fixed filenames, regular files, no symlink components, at most 32 KiB per file. Prepare records with `JSON.stringify(record, null, 2) + '\n'`, encoded as UTF-8. Every record is checked against its exact field set. Retain the expected SHA-256 of each source artifact and receipt independently of the directory being checked. Put those values in `manifest.json` and retain its expected digest separately; do not regenerate pins from whatever a later run finds on disk. Exit `0` means replay or export completed, not that any accessibility check passed; `2` means invalid input.

### `replay` manifest

Set `schemaVersion: 1`, `mode: "replay"`, and include these six digests:

| Manifest field | Fixed filename |
| --- | --- |
| `candidateSha256` | `candidate.html` |
| `scannedSha256` | `scanned.html` |
| `manualArtifactSha256` | `manual.html` |
| `report1Sha256` | `report-1.json` |
| `report2Sha256` | `report-2.json` |
| `manualSha256` | `manual.json` |

Each report has `schemaVersion: 1`, `kind: "synthetic-lighthouse-export"`, `artifactSha256` matching `scannedSha256`, and `lhr`. This exercise supports a narrow Lighthouse-shaped profile: `lighthouseVersion`, `categories.accessibility` with `score` and `auditRefs` (`[{id}]`), and `audits` keyed by those IDs. Each audit has `id`, a binary `score` (0 or 1), `scoreDisplayMode: "binary"`, and `details: {type: "table", items}`. A failure has items of the form `{node: {type: "node", selector: "#local-id"}}`; a pass has no items. Full Lighthouse exports and other scanner schemas are out of scope.

The manual record has `schemaVersion: 1`, `kind: "synthetic-manual-record"`, `artifactSha256` matching `manualArtifactSha256`, `rule`, `locator`, `result: "fail"`, and `note`. The checker merges exact `(rule, locator, artifact SHA-256)` matches and retains the independent report hashes and scores. Even an identical rule and locator remain separate when the manual record belongs to other bytes. If the candidate differs by even one byte from the scanned export, it is `untested`; older evidence is retained as `stale-for-candidate`. Scores are replayed as recorded, not recomputed. No URL is visited, no HTML rendered, and no scanner or manual check is run.

### `remediation` manifest

Set `schemaVersion: 1`, `mode: "remediation"`, `baselineSha256` for `baseline.pdf`, `proposedSha256` for `proposed.pdf` (or `null` if absent), and `findingsSha256` for `findings.json`. The findings record has `schemaVersion: 1`, `kind: "synthetic-remediation-findings"`, `artifactSha256` matching the baseline, and a `findings` array. Each row supplies `document`, `rule`, `page`, `location`, `criterion`, `staleHelpUrl`, and `nativeReference: {id, revision, tool, steps}`. A criterion-backed failure supplies a WCAG 2.2 criterion and `staleHelpUrl: null`; a stale-help advisory supplies `criterion: null` and a synthetic `https://example.invalid/` URL. Staleness is declared by the exercise record, not verified by visiting the URL.

The returned CSV keeps a stable ID from document/rule/page/location, the baseline digest, and the versioned native remediation. For the table, the proposed Word steps are to designate the top row as a header, export a tagged PDF, and retest the same table and header associations. The failure stays `open-pending-native-reexport-retest` even if proposed bytes exist; the proposed bytes remain `untested`. The stale help advisory has status `stale-reference`, not `fixed`, and is not a standards failure. To close a failure elsewhere, obtain a fresh export from the native source and run the location-specific retest against that export's pinned bytes. This exporter does not perform that retest or change a ledger.
