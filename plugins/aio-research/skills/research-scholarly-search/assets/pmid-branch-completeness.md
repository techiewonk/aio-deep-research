# Replay a synthetic PMID search by branch

Use this offline exercise to check whether a saved page chain contains the exact expected PubMed identifiers (PMIDs), whether the held abstracts link to those identifiers, and whether an unindexed record appears only in the title/abstract branch. Everything in the exercise is invented; the URL strings are fixtures, not links to verified papers.

## Run from a repository checkout

From the repository root, with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/scripts/check-pmid-branch-completeness.test.mjs
```

The title/abstract replay has two saved pages containing three distinct toy PMIDs. A separate controlled-term replay contains two of those PMIDs. The third record has no index terms and contains the toy search phrase in its abstract, not its title. The test also removes that expected ID without changing the count and demonstrates why matching a total alone is insufficient.

## Read the result

- `complete`: page numbering, continuation flags, exact totals, expected IDs, and PMID-to-abstract URL matches all agree; the sentinel is present only in the title/abstract branch.
- `terminal-zero`: a branch recorded success with exact total zero, one empty terminal page, and no pinned hits. Missing pages or an open continuation do not establish zero.
- `provider-failure`: the branch recorded a failed response, with no usable page or total (`retrieved: null`, not `0`). This makes the overall replay incomplete.
- `incomplete`: inspect the branch issues and missing IDs, the abstract issues, and `sentinelTitleAbstractOnly`. Malformed inputs are rejected before a receipt is returned.

## Reuse the bundled checker with toy data

[The checker](../scripts/check-pmid-branch-completeness.mjs) exports `checkPmidBranchCompleteness(replayJson, pinsJson)`. Pass two version-1 JSON texts; keep the independently reviewed expectations separate from the snapshot and do not regenerate them from the pages being checked.

- Pins contain `schemaVersion: 1`, the `sentinel` PMID, `abstracts` as `{pmid, url}` pairs, and `searches` keyed by `controlled-term` and `title-abstract`. Each pinned branch has `term` and its exact `pmids`. The abstract pins cover exactly the union of the two branches; the sentinel belongs to the title/abstract branch only.
- The replay contains `schemaVersion: 1`, `records` as `{pmid, url, title, abstract, indexTerms}`, and the same two search keys. Each replay branch has `term`, `outcome`, `total`, and `pages`. A successful branch records an integer total and numbered `{number, hasMore, pmids}` pages starting at 1. For `outcome: "failure"`, record `total: null` and `pages: []`.
- PMIDs are decimal strings of one to nine digits without a leading zero. Abstract URLs use the literal form `https://pubmed.ncbi.nlm.nih.gov/PMID/`. Each JSON text is limited to 65,536 UTF-16 code units. Unknown fields and duplicate member names are rejected; the checker allows up to eight pages per branch, 32 IDs per page, and 32 abstract records.

The toy predicates use exact index-term membership or a case-sensitive substring of the title or abstract. This does not parse provider responses, emulate PubMed query semantics, verify real records, or establish live search coverage. It makes no network calls.
