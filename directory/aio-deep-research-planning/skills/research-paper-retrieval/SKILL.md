---
name: research-paper-retrieval
description: Resolve a research paper by DOI, arXiv ID or citation, retrieve a permitted full-text version, and record file identity and access outcomes. Use for obtaining papers or batch full-text acquisition.
---

# Retrieve research papers

## Inputs

Take a DOI, arXiv ID, citation, or paper worklist and the intended destination. Read title, year, author and requested version when supplied. Reuse copies the researcher has provided.

## Method

1. Resolve the publication identity and expected title before retrieving full text. Distinguish preprint, accepted manuscript, version of record and corrections.
2. Look for accessible institutional, publisher or open repository copies and label which version each provides. Use the supplied destination for file retrieval. Keep access-limited items in the worklist with the next lawful access option.
3. Verify the content type and actual document identity. Record any title mismatch or ambiguity and keep it visible for review.
4. Record source URL, retrieved version, timestamp and local path. Compute a checksum when a local file was retrieved, and distinguish each attempt from its final outcome.

When the publisher's version is not accessible, follow the [open-access routes](references.md#open-access-routes) in order and record which version (version of record, accepted manuscript, or preprint) you obtained.

## Output and acceptance

Return a retrieval ledger with one outcome per requested item and a path or access reason. A retrieved item needs a checked identity, version and location. Mark uncertain matches separately so evidence extraction can choose the right copy.

## Offline held-copy handoff (R08 → R09)

Use this route for copies already held with permission. Do not search or download. Independently read the report's DOI, title and explicit version from the held copy; note where you found them. Hash those same bytes and record the source and access basis. A title match alone is never a version match.

From the package root, run `node skills/research-paper-retrieval/scripts/check-held-handoff.mjs BIBLIOGRAPHY DECISIONS`. Use an existing [bibliography worklist](../research-bibliography-management/SKILL.md) (`schemaVersion: 1`, `records` with `id`, `doi`, `title`, `year`, and `version`). This slice requires canonical lowercase DOI strings and exact title and version strings; it does not handle DOI-less records or infer aliases. The standalone checker validates the pinned worklist locally and refuses shared DOI or PMID identities that would be merged or unresolved by the bibliography reconciler. Resolve those separately before handoff.

`DECISIONS` is a UTF-8 JSON object with `schemaVersion: 1`, `kind: "held-paper-handoff"`, `bibliographySha256` (the exact worklist bytes), and `entries` with one decision per `recordId`:

- `status: "held"`: supply `candidates` (1–4). Each has `id`, `file` (a simple `.pdf` basename next to `DECISIONS`), `sha256`, observed `doi`, `title`, `version`, `source`, `accessBasis`, and `identityLocator`. Use a trusted local staging directory and keep it unchanged while checking. The checker reads only a unique exact match per record. It reports mismatches and ambiguity without handing off those paths.
- `status: "inaccessible"`: supply `reason` and `nextAccessOption`, not a path or candidate. This remains a ledger outcome even when other entries are ready.

The receipt binds both input digests. Only an entry with `status: "ready-for-extraction"` has a `pdf.path` and `pdf.sha256`. An unresolved held decision yields `not-ready` and a nonzero exit; invalid inputs produce no receipt. Limits: 256 KiB per JSON input, no duplicate keys, 16 nesting levels and 16 records; only regular PDFs up to 8 MiB are read. The checker verifies a PDF header and SHA-256 against the declaration, not PDF structure, authorship, permission, correction status, or what the PDF actually says about its identity.

For a ready entry, use the existing [native PDF extraction and excerpt tools](../research-evidence-extraction/SKILL.md). **Require the page report's `sourceSha256` to equal the receipt's `pdf.sha256` before using any text.** Keep the bibliography record ID, PDF digest, physical page, and page-text digest with the excerpt. Do not excerpt an inaccessible or unresolved entry. Native extraction is not OCR, and an excerpt is not a finding that the text supports a claim.

## Optional public adapter

The npm package includes a local command for explicitly authorized retrieval of a public, versioned modern arXiv PDF. From the package root, run `node adapters/fetch-public-file.mjs arxiv IDvVERSION SHA256 NEW-PDF --allow-network`. Supply a trusted digest for that version. The adapter refuses redirects, non-PDF responses, files over 25 MiB, mismatched bytes and existing destinations. It does not authenticate the title, negotiate access, or extract evidence; keep inaccessible records and verify document identity separately.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
