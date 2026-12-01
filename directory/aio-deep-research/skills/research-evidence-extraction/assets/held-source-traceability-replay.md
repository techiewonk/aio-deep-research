# Held-source traceability replay

Run `node --test test/research-evidence-extraction/scripts/check-held-source-traceability-replay.test.mjs` from the repository root. The source-checkout tests contain the complete fictional fixtures. The [helper](../scripts/check-held-source-traceability-replay.mjs) is an importable module, not a search or review command.

Pass each snapshot as `{ bytes, revision }`: `bytes` is a `JSON.stringify` string (UTF-8, no extra whitespace), and `revision` is the lowercase SHA-256 of that string. The helper checks the digest and limits each snapshot to 32 KiB. Use an independently recorded digest for a replay; the digest establishes byte identity, not authority or authorization. A span records the source ID, digest, locator, and zero-based JavaScript string offsets (end exclusive). For JSON field locators the offsets are relative to the field value; for `line N` locators they are relative to the complete held text field.

## Chapter and claim maps

- `chapterMap(snapshot)` keeps the author's assertions at separate section locators. An explicit input conflict pair becomes an analyst-inference edge, not a reconciliation. A section with `text: null` yields an unresolved node without an excerpt.
- `patentTrace(claimSnapshot, referenceSnapshot, scope, features)` selects held claim documents with the declared `jurisdiction` and `date`. The toy format uses one numbered claim per line, `; ` between element labels, and optional `depends on N; ` before a dependent claim's own elements. Targets outside the document are dangling; unresolvable edges do not add inherited elements. Match elements to exact standalone reference lines. Compare `FIG. N: M = label` lines for conflicting uses of the same numeral. Keep missing elements and conflicting numerals for owner review. A supplied feature candidate can yield an uncertain link; a miss applies only to the selected corpus. None of these comparisons establishes disclosure sufficiency, clearance, infringement, or freedom to operate.

## Dated authority and brief

- `authorityMap(snapshot, asOf)` joins docket, opinion, and citation entries by supplied stable IDs. The court relationships come from the fictional jurisdiction and the fixture's declared controlling court. Quote holdings separately from summaries. Report a documented vacatur only if its date is within the opinion-to-assessment window, retain the evidence locator, and leave other treatment unknown. An absent opinion remains unavailable. This replay neither extends `research-scholarly-search` nor determines the status of real authorities.
- `heldBrief([snapshotA, snapshotB], { topic, tentative })` quotes direct observations with locators and keeps the supplied tentative interpretation separate from its basis. Only a denominator recorded for the same topic can count as reported. External verification stays `not-run`.

These routines use caller-supplied labels and field roles; they don't infer conflicts, classify real courts, evaluate legal claims, or validate that an inference follows from its evidence. No acquisition, native document processing, or provider call is part of this replay.
