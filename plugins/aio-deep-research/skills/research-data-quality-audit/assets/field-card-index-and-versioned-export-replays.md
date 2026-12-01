# Held metadata audit replay

From the `aio-deep-research` checkout root, run:

```sh
node --test test/research-data-quality-audit/scripts/check-opaque-metadata-ledgers-and-offsets.test.mjs
```

The replay operates on invented labels, dates, number pairs and revision identifiers in memory. It does not read datasets or contact a service. Original and consolidated assertions have separate test cases, including where the consolidated checks share the same implementation.

- **Field cards (`S-5ceb3ca4bc7a75a6`).** [Field cards](format-batch-and-occurrence-lineage.md#credited-occurrence-intake). The original and shared checks retain separate results.
- **Offset and index declarations (`S-83f554976a282ff1`).** [Offset and index declarations](indexed-track-compatibility-replay.md#declared-offset-and-index-adapter). Native-index and release-pinned figure checks remain open.

## Versioned paper export ledger

An invented rule release (`paper-export-r1`) checks domain terms and the `(domain, entry)` compound key. The ledger exposes only fixture IDs, reason codes, the release label and counts; a different release blocks the check. This exercises the ledger mechanics only. Clinical conformance remains open without an authoritative pinned ruleset and a conformance check against it.
