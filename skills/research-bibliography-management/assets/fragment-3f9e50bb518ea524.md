# Replay recorded DOI metadata

Use `replayRecordedDoi(rows)` from [the offline checker](../scripts/check-fragment-3f9e50bb518ea524.mjs) to compare a small batch of trusted, synthetic DOI responses. This is a library function, not a resolver or CLI. It reads no files, makes no requests, follows no links, and never confirms identity or chooses a winning record.

Each response has a distinct local `id`, `requestedDoi`, `requestedFormat`, integer HTTP `status`, captured `contentType` (empty if absent), and a Node `Buffer` named `body`. Pass the original bytes, not text reserialized from parsed JSON. The checker takes 1–32 rows of up to 64 KiB each. Use bare DOI strings or `https://doi.org/` or `doi:` spellings; matching ignores DOI case and supports only simple ASCII suffixes. The checker does not URL-decode or repair DOIs.

| Requested format | Expected media type | Supported profile |
| --- | --- | --- |
| `datacite-json` | `application/vnd.api+json` | A single `dois` Dataset record with matching `data.id` and `attributes.doi`, a title, publication year, version, `publisher` carried as the repository label, and DOI `IsSupplementTo` relations. The link goes **from the dataset to the related paper**. The checker does not resolve the paper or verify its resource type. |
| `csl-json` | `application/vnd.citationstyles.csl+json` | One record with `DOI`, `title`, an issued year in `issued.date-parts`, and ordered `author` entries with `family` and `given`. |
| `bibtex` | `application/x-bibtex` | One literal `@article` with one braced field per line. Supply `doi`, `title`, a four-digit `year`, and `author` names written `Family, Given` and joined by ` and `. No macros, nested braces, TeX escapes, or multiline values. |

The receipt retains every attempt in input order with its requested format, HTTP status, content type and SHA-256 of the exact body. It distinguishes non-200 responses (`http-status`), wrong media type (`media-type`), unusable metadata (`invalid-metadata`) and a valid but different DOI (`doi-mismatch`), in that order. A failed fallback is another held attempt, not a retry instruction. Keep the bytes with the receipt if the evidence must be independently rehashed.

Accepted means a row matched its request and format profile, not that the response is authentic. The checker compares observed title, year, ordered authors and version across accepted responses for the same DOI; a missing field is not treated as a conflicting value. Each conflict identifies the differing field and the response IDs where its values can be inspected. `identityConfirmed` stays `false` even when no conflicts are detected. Review conflicts and failed attempts before handing metadata to any citation-key or identity workflow. This bounded profile is not a general-purpose parser or a substitute for provider authentication.
