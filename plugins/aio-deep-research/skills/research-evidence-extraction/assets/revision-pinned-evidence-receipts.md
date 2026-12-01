# Receipts for held evidence

Use these local receipt patterns after acquisition. The evidence-extraction skill already covers byte-checked text excerpts, whole-figure captures, permission-scoped literal lookup, and native PDF page exports. Keep those checks at intake. This handoff adds typed decisions that those artifacts alone cannot express: identity ambiguity, region and time alignment, adverse treatment, field availability, an answer reversing a cited reading, and resumable page coverage.

In the checkout root, replay the single fictional fixture with Node.js 22 or later:

```sh
node --test test/research-evidence-extraction/revision-pinned-evidence-receipts.test.mjs
```

The helper functions consume prepared records or a caller-supplied local reader. They issue no requests and write no files. The fixture uses classroom materials and made-up administrative rules. Its declared access, observations and rules are test inputs, not proof of authority, human review, file conversion, media inspection, legal applicability or scientific support.

| Receipt | Keep together | Keep separate |
| --- | --- | --- |
| Reference identity | Exact local ID, source and release, property endpoint ID and definition, units, locator, observation type and source date | Deduplicate IDs, not dated rows or endpoint definitions. An alias can name two candidates. No match, missing property and unavailable source are distinct. A cached availability assertion is not current confirmation. |
| Media locators | Narration and frame time ranges on the same source revision; physical page, region and caption revision for a figure | Store commentary and visual observations separately from the comparison. Opposing directions on the same topic are contested; an uninspected or missing visual is unresolved. Keep unmatched panels. Nothing is published. |
| Dated policy sources | Jurisdiction, queried date, pinned provision revision and effective interval; adverse records linked to that exact revision | Keep effective text, adverse treatment and inaccessible records in separate lists. Incomplete coverage is not a basis for applicability, and the ledger does not give advice. |
| Study fields | Source revision, physical page, page-text digest, exact quote and Unicode code-point offsets (end exclusive) | Withhold values from unversioned, truncated and abstract-only inputs. A scoped `not-reported-in-reviewed-span` requires a declared reading and verified locator; it is not a finding about the rest of the document. Locating an excerpt does not assess support. |
| Opposing corpus notes | Both versioned locators, exact quotes and their pinned text; check an answer against the typed reading for its exact citation | Skip denied payloads before reading. An agreeing uncited note cannot rescue a reversed citation. The typed reading is caller-supplied, not inferred from the quote or a ranking. |
| Held document coverage | Keep the original digest and page-text digests separately. Retain every item and page disposition, section locator for a supplied section export, and the limits of the review | Enter a page cut only at a reviewed boundary, not on a keyword hit. Retain pending, unreadable and excluded pages separately. Resume without duplicating page notes; quarantine prior notes when the original pin changes. Never read denied or unavailable items. |

Supply independently recorded pins and already scoped local data when applying the patterns. Page numbers are one-based physical locators; time ranges are milliseconds with an exclusive end. A figure region is `[x, y, width, height]` in the held export’s coordinate space. ISO dates are compared as calendar dates. `coverageLedger` takes one explicit window per held item and uses the previous receipt for resume; its reader is responsible for checking the original digest before returning page text. It does not parse or edit PDFs or XML. Do not treat a ledger built from a limited window as full-document coverage.
