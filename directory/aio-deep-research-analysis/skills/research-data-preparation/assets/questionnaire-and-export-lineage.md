# Questionnaire and export lineage

From the checkout root, run the shared acceptance fixture with Node.js:

```sh
node --test test/research-data-preparation/questionnaire-and-export-lineage.test.mjs
```

The fixture uses only invented classroom records, teaching coordinates and mock filings. A held result means no derived value or claim is emitted for that operation; the inputs and reasons remain inspectable. The expectations below are not test results.

| Check | Expected behavior |
| --- | --- |
| Catalog alignment | [Incompatible coordinate metadata](calibrated-coordinate-alignment.md#incompatible-coordinate-metadata) |
| Choice questionnaire | [Questionnaire profile keys](survey-scoring-handoff.md#questionnaire-profile-keys) |
| Codebook | [Contested codebook locators](keyed-codebook-export.md#contested-codebook-locators) |
| Survey | [Instrument-bound survey export](survey-scoring-handoff.md#instrument-bound-survey-export) |
| Filings | [Two-issuer negative control](filing-fact-comparability.md#two-issuer-negative-control) |
| Ordering | [Ordering direction sensitivity](#ordering-direction-sensitivity) |

## Reused checks

These focused checkout commands replay the existing examples without adding a second implementation:

```sh
node --test --test-name-pattern='series-only search and two-platform sample join' test/research-data-preparation/scripts/check-frozen-data-lineage.test.mjs
node --test --test-name-pattern='known FITS linear-WCS control points' test/research-data-preparation/scripts/check-toy-signal-peak-fidelity.test.mjs
node --test --test-name-pattern='feature export withholds duplicate and swapped labels' test/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.test.mjs
```

[Series-only and label controls](sample-matrix-lineage.md#series-only-and-label-controls), [Linear WCS control](calibrated-coordinate-alignment.md#linear-wcs-control), [keyed numeric feature export](evidence-revision-feature-and-cohort-ledger.md#keyed-numeric-feature-export). These commands do not add independent evidence or verify a live catalog, general file reader, native instrument processing or real identification. Chemical structure normalization is outside this fixture.

## Ordering direction sensitivity

Compare a teaching ranking with its reverse. Report direction sensitivity and leave measured chronology unset because neither ranking supplies an independent timing anchor.

A measured-chronology claim stays held without an independent timing anchor.
