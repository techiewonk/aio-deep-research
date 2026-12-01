# Conference figure handoffs

From the checkout root, run `node --test test/research-figure-planning/conference-handoffs-and-print-receipts.test.mjs`. The companion module works offline. It does not render a poster, read an external source, record a real review, or approve a release.

## Draft from a fixed study

See [Draft from a fixed study](offline-figure-handoffs.md#draft-from-a-fixed-study) for the five-minute outline, poster skeleton, and plain-language draft from the same pinned study.

## Bind a printable proof to its source asset

See [Bind a printable proof to its source asset](poster-trim-and-credit-proof.md#bind-a-printable-proof-to-its-source-asset) for the supplied-record gate.

## Try the illustrative explainer

`hypotheticalExplainerPage()` returns a standalone HTML file with no external dependencies. From the checkout root, redirect the output of this command to a new local `.html` file, then open that file offline:

```sh
node --input-type=module -e "import { hypotheticalExplainerPage } from './skills/research-figure-planning/scripts/check-conference-handoffs-and-print-receipts.mjs'; process.stdout.write(hypotheticalExplainerPage())"
```

The prompt comes before the readout. The single range control starts at two and leaves the result hidden until a change. The two outputs come from `hypotheticalReadout`: four bundles times the selected size, compared with the fixed baseline of eight cards. The arrow conveys direction without color; the text reports the same direction and the count. No part represents measured data.

An actual offline browser check remains open: tab to the control, change it with the arrow keys, and compare the text and direction symbol at settings 1, 2, and 3. Check the initial hidden state, focus visibility, the announcement of the textual readout, and that no unrelated control is required. The Node fixture checks arithmetic and wording, not a person's prediction or a browser event.

## Reuse existing checkout checks

- `node --test test/research-figure-planning/scripts/check-offline-figure-handoffs.test.mjs` covers walkthrough budget and result parity, omitted caveat and stale PDF record, figure reorder with explicit removal and repaired cross-references, and the editable label reconstruction receipt. Its render and re-review observations are supplied records; those fixtures do not establish exact-render evidence. See [Offline figure handoffs](offline-figure-handoffs.md).
- `node --test test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs` covers slice-specific invalidation, pinned vector and raster outputs and decoded raster dimensions. The actual placed-width test needs locally configured trusted PDF tools; do not infer a physical measurement from the manifest. Local include and label parity across PDF, SVG, and PNG are separate from this lineage check.
- `node --test test/research-figure-planning/poster-trim-and-credit-proof.test.mjs` is the separate trim, credit, font and editability fixture; follow the [poster trim and credit proof guide](poster-trim-and-credit-proof.md#shared-local-acceptance-fixture) for its local PDF tool prerequisites. It does not substitute for the caption, media-size and asset checks on a new printable.
