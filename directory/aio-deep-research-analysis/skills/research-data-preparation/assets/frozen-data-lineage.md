# Frozen preparation receipts

This R24 fixture checks data lineage before handoff. From the checkout root, run `node --test test/research-data-preparation/scripts/check-frozen-data-lineage.test.mjs`. The cases share one local replay; every record and release is fictional. The replay is proposed, not executed or verified here.

| Case | What to retain and what to block |
| --- | --- |
| `S-749aa24336118743` Park raster | [Integer grid raster difference](calibrated-coordinate-alignment.md#integer-grid-raster-difference). No reprojection. |
| `S-764537c77f5fd119` Codebook | [Paired JSON and Markdown](keyed-codebook-export.md#paired-json-and-markdown). Exact fixture bytes only. |
| `S-7f9402147d6bfbd8` Trace identity | [Pinned response and locators](numeric-measurement-fidelity.md#pinned-response-and-locators). No instrument decoding or lookup. |
| `S-b6d4174aae5a2348` Cell representation | [One-site cube and occupancy](toy-periodic-grid-fidelity.md#one-site-cube-and-occupancy). No native conversion or materials-tool claim. |
| `S-c7cee75ff759a36d` Waveform handoff | [Sample grid and mask](numeric-measurement-fidelity.md#sample-grid-and-mask). No clock observation, interpolation or clinical interpretation. |
| `S-cb0c0b55b59caf6c` Accession lineage | [Series-only and label controls](sample-matrix-lineage.md#series-only-and-label-controls). No live lookup. |
| `S-d4d71838db14c132` Teaching reference receipt | [Fictional reference coverage](annotation-alias-intervals.md#fictional-reference-coverage). No license or authorization. |
| `S-d481838ce46ac067` Annotation identity | [Distinct eligible IDs](annotation-alias-intervals.md#fictional-reference-coverage) and [Retired alias control](annotation-alias-intervals.md#retired-alias-control). No real reference authority. |

These receipts test only the local schema and handoff decisions. Organism and review tags are literal fixture metadata: no real human or biological data, reference databases, biological engineering, provider execution or external authority are involved.
