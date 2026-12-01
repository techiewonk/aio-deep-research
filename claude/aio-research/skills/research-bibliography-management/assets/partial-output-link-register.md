# Check a partial output link register

Use the [local checker](../scripts/check-partial-output-link-register.mjs) to record what already-held metadata does and does not establish. It preserves directed links, keeps versions distinct, and reports missing evidence without trying to retrieve it. It does not read full text, open linked files or landing pages, or grant permission to do so.

From a repository checkout:

```text
node skills/research-bibliography-management/scripts/check-partial-output-link-register.mjs HELD.json HELD_SHA256 REVIEW.json REVIEW_SHA256
node --test test/research-bibliography-management/scripts/check-partial-output-link-register.test.mjs
```

Pass a separate lowercase SHA-256 digest for the exact reviewed bytes of each input. In `REVIEW.json`, `heldSha256` must also match the held input's digest. Use regular files on a trusted local filesystem, not links or network shares. Each input is limited to 64 KiB of UTF-8 JSON, without a BOM, duplicate members (including escaped spellings), unknown fields, or more than eight container levels.

## Held metadata

This example is synthetic. The identifiers are not citations or fetch targets.

```json
{
  "schemaVersion": 1,
  "pages": [{"number": 1, "hasMore": true, "records": [
    {"id":"cedar-draft","kind":"preprint","doi":"10.99999/cedar-draft","version":"v1","title":"Cedar screen"},
    {"id":"cedar-journal","kind":"journal","doi":"10.99999/cedar-article","title":"Cedar screen, revised"},
    {"id":"lichen-draft","kind":"preprint","doi":"10.99999/lichen-draft","version":"v1","title":"Lichen screen"}
  ]}],
  "links": [{"from":"cedar-draft","type":"published-as","to":"cedar-journal","page":1}],
  "candidates": []
}
```

Pages start at 1 and are consecutive (1–8 pages, up to 16 records each). Every nonfinal captured page must have `hasMore: true`. If the last captured page also says `true`, the receipt marks paging `partial` and records the next page number without requesting it. `captured-complete` means only that the held listing has no recorded continuation.

Every record has a unique local `id` and one `kind`. Use lowercase letters, digits, dots, underscores and hyphens for IDs and revision labels (1–64 characters, starting with a letter or digit). Additional fields are required only as follows:

| Kind | Additional fields |
| --- | --- |
| `preprint` | Bare lowercase `doi`, explicit `version`, `title` |
| `journal` | Bare lowercase `doi`, `title` |
| `project` | `name` |
| `dataset` | Bare lowercase `doi`, `landing` (`null` if missing; otherwise HTTPS metadata only) |
| `file` | `revisions` (1–8 distinct revision IDs) |
| `paper`, `registration`, `withheld-file` | None; do not include private locators or contents |

The checker accepts only simple bare DOI spellings and does not resolve them. Titles and names must be nonempty, trimmed and at most 160 characters. Two versions can share a preprint DOI but cannot share the same DOI/version pair.

Enter only explicit identifier-level relations in `links` (up to 64). Each edge names a held `from` and `to` ID, a `type`, and the captured `page` providing the evidence. Supported directions: preprint → journal (`published-as`); project → registration, preprint, paper, dataset or file (`has-registration`, `has-preprint`, `has-paper`, `has-dataset`, `has-file`); newer dataset → older dataset (`is-new-version-of`). Keep supplied title leads (preprint → journal, `title-match`) and project-name leads (paper → project, `project-name-match`) in `candidates` (up to 32), using the same edge fields. Even literal title or name equality is not enough to confirm a link.

## Review selection and receipt

The review input has exactly three fields. Replace the placeholder below with the held input's digest before pinning the review bytes:

```json
{"schemaVersion":1,"heldSha256":"HELD_SHA256","files":[]}
```

`files` can list up to 16 exact `{ "id": "kiln-manifest", "revision": "r04" }` pairs, at most one per held `file` ID. The checker rejects unlisted revisions and selections of withheld files; it never picks the latest revision or opens the file.

- In the example, `publications` returns the journal DOI for `cedar-draft` as `verified` against the held explicit edge. It leaves `lichen-draft` `unknown` because paging is truncated. Even a captured-complete listing with no explicit link leaves the counterpart unknown.
- `records` retains identity and captured page. `links` preserves the supplied direction without merging or adding inverses; `candidates` remain `unresolved`.
- `reviewedFiles` identifies the selected metadata revision only. `withheldFiles` and missing `datasetLandings` remain `unresolved`; a supplied landing locator is `recorded-not-checked`.

Exit `0` produces a valid held receipt, possibly with unresolved rows. Exit `2` means the inputs could not be accepted and no receipt was issued. Neither input is changed.
