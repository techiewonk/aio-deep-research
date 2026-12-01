# Check link evidence in a partial archive

Use this offline check to verify what one held page actually contains. It can retain a directed parent-to-child link or a candidate's feature locators without treating a missing page as evidence of absence.

## Check a held page

Use an installed, trusted Node.js 22 or newer. From the checkout root, pass the unchanged bytes of a permitted local page on standard input and the lowercase SHA-256 pin retained independently of those bytes. These commands use POSIX shell redirection; do not use a text pipeline that may change the bytes.

```sh
node skills/research-dataset-collection/scripts/check-partial-archive-link-evidence.mjs SHA256 links < page-1.json
node skills/research-dataset-collection/scripts/check-partial-archive-link-evidence.mjs SHA256 matches A B C < page-1.json
```

The checker accepts one UTF-8 JSON page of at most 64 KiB. Both formats require `schemaVersion: 1`, `page: 1`, and `hasMore: true`. They describe a held slice, not a complete export or a generic provider format. Use the archive's role and feature declarations as data; do not add inferred rows, links, or locators before checking it.

- **Links** (`kind: "partial-archive-links"`): `entities` contains unique `{id, role}` entries with role `parent` or `child`. `links` contains `{type, parentId, childId}` entries with type `parent-includes-child`; both endpoints must agree with the archived roles, and each child can appear at most once. A receipt retains both IDs, the type, and a JSON Pointer such as `/links/0`. Reversed types or endpoints are rejected. An empty `capturedLinks` array says only that page 1 contained none; `unseenLinks` remains `unknown`.
- **Matches** (`kind: "partial-archive-matches"`): `anchorId` must agree with the command's anchor. `matches` contains unique `{candidateId, features}` entries, with `features` an array of short identifier tokens. A requested candidate is `feature-supported` only if its captured row has a feature; a pointer such as `/matches/0/features/0` resolves against the exact pinned page. An unseen candidate is `unknown` with reason `not-in-captured-page`; a captured candidate without features is also `unknown`, with reason `no-feature-in-captured-row`. Neither is a no-match finding.

An exit-0 receipt identifies the checked bytes and reports incomplete coverage, with page 1 captured and page 2 the first unseen page. Invalid input, including a stale pin, duplicate JSON keys, unexpected fields, or a terminal page, exits 1 without a receipt. The checker does not verify who produced the bytes, the truth of an archived claim, similarity quality, or any later page.

## Keep archive evidence separate from grouping

Use `check-recorded-extract-group.mjs` for a normalized worklist and a grouping request. Its replay can distinguish two stored revisions of the same observation window and withhold inputs for a parent/component overlap or denied/incomplete coverage. It checks declared relationships and capture references in that worklist; it does not independently verify separate archive bytes. A successful partial-page receipt is not permission to aggregate.

In the source checkout, run the independent synthetic tests together:

```sh
node --test test/research-dataset-collection/scripts/check-partial-archive-link-evidence.test.mjs test/research-dataset-collection/scripts/check-recorded-extract-group.test.mjs
```

The partial-page tests read actual local fixture bytes, check fixed pins, and resolve both pointers in the saved fixtures. The group tests replay recorded rows with distinct retrieval dates, a shared observation window, and simulated denial and missingness. No provider, real access denial, or unseen page is observed.
