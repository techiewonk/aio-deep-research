---
name: research-bibliography-management
description: Normalize and reconcile bibliographic worklists by exact identifiers, retain conflicts and uncertain versions, and produce conservative duplicate and title-year candidate records.
---

# Normalize and maintain research bibliographic records

## Required inputs

Source worklist, held records, identifiers and target bibliography format. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Reconcile DOI and repository identifiers.
2. distinguish versions, corrections and duplicates.
3. preserve original records.
4. export a stable citation key and unresolved match status.

## Handoff

Versioned bibliography and identity exception log. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

An unresolved or conflicting identifier is not silently accepted. If the check fails, return to the stage that owns the source artifact and keep the finding open.

Use the [edition-specific page replay](references.md#edition-specific-page-evidence) to preserve a page locator on the checked edition only. A record of a physical holding is not full-text retrieval.

Use the [same-name author replay](references.md#same-name-author-work-binding) to keep distinct person identifiers and allow export of only exact reviewed work-to-person links.

## Reconcile a local worklist

Run `node scripts/reconcile-identities.mjs assets/identity-fixture.json > identity-decisions.json`. The input contains `schemaVersion: 1` and `records` with distinct `id`, `title`, four-digit integer `year`, and a declared `version`; `doi` and `pmid` are optional strings. Use `unspecified` when the version is unknown. Keep the original worklist unchanged.

The helper normalizes DOI spelling, matches exact DOI or PMID, and groups transitively linked records only after checking the whole group for conflicting identifiers and versions. It records the first listed member as the retained ID; this is input order, not a quality judgment. A title/year match alone produces a candidate, not a merge. An unresolved group retains every record. Check that input counts equal retained plus duplicate counts before passing decisions to screening.

This is local reconciliation only. It does not resolve IDs externally, establish paper identity, choose a version of record, or verify citation support.

## Reconcile held collection keys

Use the [held collection key check](references.md#held-collection-keys) to compare pinned local selection and normalized export snapshots. Keep each collection membership even when several refer to one work. A stale key, a reported export failure, and an omitted item are distinct outcomes. The helper does not read a native exporter directly or sync with a provider.

## Preview additions and bilingual metadata

- [Export an explicitly reviewed selection](references.md#reviewed-bibliography-selection): audit the full pinned batch, retain diagnostics for excluded entries, and replay only the selected eligible rows without silently merging identities.
- [Preview bibliography additions](references.md#bibliography-append-preview): keep existing entries unchanged, skip exact same-version duplicates, and propose an unused key without resolving a version conflict.
- [Preview bilingual bibliography records](references.md#bilingual-bibliography-preview): retain original-script names, byline order, and supplied translations; never use transliteration alone to merge identities.

## Replay held bibliography exchanges

- [Map and replay a held bibliography export](references.md#held-provider-bibliography): retain exact field lineage and literal title braces; withhold export when DOI versions conflict.
- [Report partial collection retrieval](references.md#held-collection-retrieval): separate retrieved, failed, and omitted items; keep failed items pending.
- [Check a held note round trip](references.md#held-note-round-trip): preserve note-level locators and distinct revisions even when they share a DOI.

- [Preview a tagged collection export](references-2.md#tagged-collection-preview): preserve literal item IDs and observed memberships; detect malformed rows before reconciling expected keys.
- [Preview duplicate collection memberships](references.md#duplicate-membership-preview): propose a union for exact DOI/version matches, flag missing attachment evidence, and keep both originals unchanged.
- [Export a selected held identifier match](references.md#held-identifier-export): round-trip the reviewed match with exact field provenance while withholding unresolved records.

These checks use saved local records. They do not contact a provider, run a native adapter, or establish completeness beyond the supplied inputs.

Use the [partial output link register](references.md#partial-output-link-register) to retain directed, evidenced relationships without merging versions or promoting an unresolved title match. Missing pages, withheld files, and unknown landing links remain explicit.

Use the [patent lifecycle crosswalk](references.md#held-patent-lifecycle) to retain explicit application, publication, and grant links without conflating a same-number trademark.

## Check held identifier replies

Use the [held identifier intake check](references.md#held-identifier-intake) to compare pinned local DOI, PMID, and arXiv fixture requests and replies. Keep exact source-field pointers, distinguish missing replies from key collisions, and leave conflicting versions unresolved. An optional pinned BibTeX draft can be diagnosed without rewriting it. The checker does not contact a resolver or assess scientific support.

## Diagnose a held BibTeX draft

Use the [read-only BibTeX diagnostic](references.md#bibtex-repair) to locate malformed braces and duplicate keys in the reviewed export format. It does not rewrite the draft or resolve a DOI-version conflict. Keep the originals and reconcile identity separately before attempting a new export.

## Export a checked BibTeX draft

Use the same version 1 identity worklist and add a `bibtex` object to retained records. Specify `key`, `type` (`article` or `misc`), and `authors` as ordered `{ "family": "…", "given": "…" }` pairs. Both entry types can supply `editors` as an ordered list of 1–64 such pairs; omit the field when no editor is documented. For `article`, record `journal`; other supported optional fields are `journal`, `volume`, `number`, and `pages`. Use `provenance` with one `{ "sourceSha256": "…", "locator": "…" }` record per emitted field: `title`, `year`, `version`, `author`, `editor` for a supplied `editors` list, each supplied optional field, and `doi` or `pmid` when present. Do not guess missing fields or reuse an unresolved version marker.

```sh
node scripts/export-reviewed-bibtex.mjs check bibliography.json
node scripts/export-reviewed-bibtex.mjs export bibliography.json > references.bib
```

Check before redirecting an export to a new filename. The checker replays identity reconciliation against the exact worklist bytes and reports stable key mappings, duplicate key collisions, conflicting fields, and missing provenance. Unresolved groups stay in the input; an export with findings exits nonzero and writes no BibTeX. Version markers and title capitalization are retained, and supported special characters are emitted as literal text rather than source commands. Review the Unicode draft in the intended bibliography backend and verify passage support separately; this helper does not compile the draft or authenticate metadata.

## Check a local BibTeX round trip

```sh
node scripts/export-reviewed-bibtex.mjs round-trip bibliography.json REVIEWED_SHA256 returned.bib
```

Use `inputSha256` from the reviewed, ready BibTeX check. Replay verifies the worklist pin, reruns identity and export checks, and compares the returned file to a fresh rendering of the checked export without modifying either input. A conflict blocks comparison before any bibliography or key map is emitted. The receipt records both file digests and the reference key map; it matches exact citation keys and compares the entry type and every emitted field, including title protection braces, literal Unicode, ordered authors and editors, optional fields, and the version in the `Version:` note. It accepts LF or CRLF and allows record and field reordering, but does not normalize text or reinterpret equivalent-looking values.

A mismatch exits 1 with `round-trip-mismatch` and reports missing, changed, or unexpected records or fields, with serialized field values where applicable. Malformed or unsupported input exits 1 with a diagnostic and no comparison receipt. This is only for the local `article`/`misc` subset (regular UTF-8 files up to 20 MiB and 512 entries); duplicate keys including case collisions, duplicate fields, other fields such as `publisher`, macros, and alternate BibTeX syntax are refused rather than imported or repaired. This does not run TeX or validate a style, provider export, metadata source, or citation claim.

## Export a checked RIS draft

Use the same version 1 worklist and `bibtex` metadata, with no separate RIS input schema. Inspect the RIS check's `keyMap` and `findings`. If it reports `declared-export-ready`, pass its `inputSha256` to `export` and write to a new filename with UTF-8-preserving redirection (for PowerShell, use version 7.4 or newer for native byte redirection).

```sh
node scripts/export-reviewed-ris.mjs check bibliography.json
node scripts/export-reviewed-ris.mjs export bibliography.json REVIEWED_SHA256 > references.ris
```

Both commands rerun the exact BibTeX check and require its receipt to match the worklist bytes. The RIS `ID` is the retained citation key; keep the check receipt alongside the draft for the retained and duplicate source-ID crosswalk. A failed export exits nonzero with no RIS on stdout, though shell redirection may still create an empty file.

The UTF-8 draft maps `article` to `JOUR` and `misc` to `GEN`. It retains literal titles, ordered `Family, Given` authors (`AU`) and editors (`ED`), year, journal, volume, issue, the bare normalized DOI, and PMID as a labeled accession value. Version is a labeled note. Simple page labels or ranges map to `SP` and `EP`; an en dash or double hyphen is also preserved in a supplied-pages note. Commas inside author or editor components and unsupported page forms are reported as unrepresentable; no fields are guessed or silently repaired.

## Check a local RIS round trip

```sh
node scripts/export-reviewed-ris.mjs round-trip bibliography.json REVIEWED_SHA256 returned.ris
```

Use the SHA-256 from the reviewed RIS check and a held copy of this tool's article/misc draft. The command reads both files without modifying them, regenerates the checked export in memory, and compares records by exact `ID`. It compares every literal tag value, including the ordered `AU` and `ED` lists, `Version:` and `Supplied pages:` notes, and all fields that were present in the draft. It accepts CRLF or LF and does not require record order or singleton tag order to match; it never trims or normalizes Unicode values. Extra, missing, or changed fields fail; unsupported tags or note types, duplicate IDs (including case collisions), and malformed records also fail. The RIS input must be a regular local UTF-8 file up to 4 MiB and at most 512 records.

Exit 0 with `round-trip-preserved` means only that the supported draft fields were preserved. Field or record mismatches exit 1 with a receipt identifying the affected key and, for field differences, the tag or note label. RIS field findings retain the literal `before` and `after` values as ordered arrays (`null` means the field is absent). Malformed or unsupported RIS exits 1 with a diagnostic instead of a receipt. This is not a general RIS importer, reference-manager integration, or a metadata verification step.

## Hand off both drafts for local review

1. Run both `check` commands on the same canonical `bibliography.json`. Proceed only if both are ready and report the same `inputSha256` and key map. Keep the worklist unchanged.
2. Export the BibTeX and RIS drafts to separate new files. Run both `round-trip` commands with the same reviewed `inputSha256` and the exact draft files. Keep the two replay receipts with the drafts and worklist pin; each receipt identifies its own draft bytes by SHA-256. Hand off the pair as preserved only if both replays pass.
3. Replay returned copies against that same pin, not against each other. Review findings by citation key: a changed literal-brace title shows the original and returned title values, and a missing page range identifies the original BibTeX `pages` value or missing RIS `SP`/`EP` tags and supplied-pages note where emitted. A missing field is not a suggestion to fill it in. Leave the worklist and drafts unchanged; return discrepancies for review.

## Check and replay a local CSL-JSON draft

```sh
node scripts/export-reviewed-csl-json.mjs check bibliography.json
node scripts/export-reviewed-csl-json.mjs export bibliography.json REVIEWED_SHA256 > references.json
node scripts/export-reviewed-csl-json.mjs round-trip bibliography.json REVIEWED_SHA256 returned.json
```

Use the same worklist; there is no separate intake format. CSL-JSON reruns the exact BibTeX check. Review the CSL-JSON findings and keep its ready check's `inputSha256` and `keyMap`. For a three-format handoff, all three checks must be ready with the same worklist digest and key map, and all three replay receipts must pass against that digest.

The projection maps `article` to `article-journal`, `misc` to `document`, the citation key to `id`, and the year to `issued.date-parts`. It preserves literal titles, ordered `family`/`given` author and editor pairs, version, and supplied journal, volume, issue, pages, normalized DOI and PMID. Unsupported retained fields or extra name components are refused, not dropped or inferred. Provenance and source-ID lineage stay in the worklist and check receipt rather than becoming CSL fields.

Replay requires a regular UTF-8 draft of at most 4 MiB and 512 items. It compares against the deterministic projection of the pinned worklist and records each file's SHA-256. Missing or changed supported fields produce keyed findings with before/after values where applicable. Even byte-only changes such as reformatting fail; this check is for an exact held draft, not for equivalent CSL serializations. Unsupported fields, duplicate JSON object keys, and duplicate item IDs (including case collisions) are refused. No citation styles are loaded or rendered, and no external service or processor is used.

## Preflight citation keys against a held bibliography

Use a reviewed usage snapshot and save the JSON from a successful local BibTeX, RIS, or CSL-JSON `round-trip` against the intended worklist revision. Confirm the receipt's `inputSha256` and draft digest identify the worklist and draft you intend to hand off. Record the SHA-256 of the exact usage and receipt files at review time, then supply those two lowercase hex pins (not the worklist or draft digest) at preflight:

```sh
node scripts/citation-key-preflight.mjs aux recorded.aux USAGE_SHA256 receipt.json RECEIPT_SHA256
node scripts/citation-key-preflight.mjs manifest usage.json USAGE_SHA256 receipt.json RECEIPT_SHA256
```

- **Recorded AUX** is a citation-only snapshot, not a general `.aux` reader. It accepts blank lines, stand-alone `\relax` lines, and one `\citation{Key,OtherKey}` record per line, with optional spaces or tabs around the line and around comma-separated keys. LF and CRLF are accepted. At least one citation is required. Other directives (including `\@input`, `\bibdata`, and biblatex commands), comments, wildcards, nested braces, and empty key tokens are refused. Supply a reviewed manifest rather than treating a partial extract as complete. No auxiliary paths are followed and TeX is never run.
- **Usage manifest** is a JSON object with exactly `schemaVersion: 1` and `citationKeys`, for example `{"schemaVersion":1,"citationKeys":["Atlas:25","Missing-1","Atlas:25"]}`. Use an explicit empty array to record zero citations. Both formats accept keys matching `[A-Za-z][A-Za-z0-9:_-]{0,95}`. Matching is case-sensitive; keys and source IDs are not rewritten. Repeated uses are recorded, not treated as duplicate bibliography entries.
- **Bibliography receipt** must be version 1, `round-trip-preserved`, with an empty `findings` array and exactly one of `bibtexSha256`, `risSha256`, or `cslJsonSha256`. Each key-map row has `citationKey`, `keptId`, and `sourceIds` beginning with `keptId`. Duplicate JSON members, duplicate bibliography keys (including case collisions), and repeated source IDs are refused. The pins bind the supplied snapshots; preflight does not regenerate the round trip, authenticate the receipt, or read the worklist or draft.

Use regular local UTF-8 files without BOMs (up to 1 MiB per file, 8,192 characters per recorded AUX line, 4,096 citation occurrences, 512 retained keys and 512 total source IDs). On valid inputs the JSON report binds the usage and receipt byte digests and carries forward the receipt's worklist and draft pins. It lists exact matches with lineage, blocking `missing-citation-record` findings, and informational `unused-retained-key` findings. Usage positions are 1-based line numbers or manifest array positions. For example, if the bibliography retains `Atlas:25` and `Sky_2026`, the sample manifest blocks on `Missing-1` and reports `Sky_2026` as unused. Exit `0` means all supplied uses matched, `1` means at least one is missing, and `2` means the inputs or pins were refused (no report).

A missing citation record is a bibliography discrepancy, not a verdict about the claim. A matching record does not establish passage support. Report claim support as not assessed and send any claim-verification work to a separate evidence check.

## Convert citations between styles

Convert from structured records with a citation processor and a named style file, never by rewriting formatted references. Follow the [style conversion guide](references.md#citation-style-conversion) and verify that every in-text citation and identifier survives.

## Additional local fixture replays

See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
