# Review work bindings for same-name authors

A name match, a shared candidate work, or even a single listed candidate is not an authorship decision. Keep the authors under their distinct identifiers and retain dated affiliation claims with their local evidence locators, including claims that disagree within the same month. Do not select a preferred affiliation just to resolve the work list.

## Replay a reviewed synthetic snapshot

Use [`checkSameNameAuthorWorkBinding(bytes, expectedSha256)`](../scripts/check-same-name-author-work-binding.mjs) with the held bytes and the SHA-256 recorded at review time. It takes one 1–16,384-byte UTF-8 snapshot in the form `JSON.stringify(snapshot) + '\n'` (one LF, no BOM). The pin covers the exact bytes of the whole snapshot: authors, work candidates, and decisions. Do not recompute a pin for changed bytes without re-reviewing the snapshot.

The version-1 snapshot has exactly `schemaVersion`, `authors`, `works`, and `reviews`:

- `authors`: two `{ orcid, name, affiliations }` records. The names are identical and the identifiers are distinct. Identifiers are fictional `synthetic-orcid:` tokens shaped like ORCIDs; they are not registry identifiers. Each author has 1–8 `{ month, organization, locator }` claims. Use `YYYY-MM` for the observed month and retain competing claims as separate entries.
- `works`: 1–16 `{ workId, title, candidateOrcids }` records with distinct `synthetic-work:` IDs. At least one list must contain both authors. Work titles can repeat; neither titles nor affiliations participate in binding decisions.
- `reviews`: at most one `{ workId, orcid, reviewerId, decision, locator }` per exact candidate pair. Use a `synthetic-reviewer:` ID and a local evidence locator. `approved` allows that pair; `rejected` withholds it. Omit the review when the pair is pending. Unknown pairs and duplicate decisions make replay fail rather than selecting one decision arbitrarily.

Inspect the receipt's `authors`, `works`, `reviews`, `withheld` and `snapshotSha256`. Only `exportLinks` is the export projection: it contains `{ workId, orcid }` for each approved pair and nothing for unreviewed or rejected pairs. For example, approval for Fold East and author A does not release Fold East and author B, or Fold West and author A, even if the works share a title. A pin or input failure throws and returns no projection.

This is an offline synthetic replay, not a check of the ORCID registry, reviewer authenticity, real authorship, or a provider's metadata. It emits no bibliography format and does not gate any other exporter.
