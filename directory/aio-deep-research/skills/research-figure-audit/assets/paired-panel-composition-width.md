# Audit a paired-panel composition at its placed width

Measure the figure on the final PDF page, not the page itself. Check the delivered PNG’s decoded dimensions separately. A current review receipt, a matching file digest, or a 300 dpi metadata tag cannot substitute for either measurement.

## Bind each review to the artifacts it covers

In this synthetic exercise, panel A uses two ledger rows with values 7 and 13; panel B uses two rows with values 10 and 17. The grayscale marks encode those values as lengths in millimetres. Each panel subject binds its row IDs, values, and drawing geometry. The ordered composite manifest binds both panel subjects, the 178 × 40 mm placement, the 300 dpi target, and the exact PDF and PNG hashes. Keep the manifest and receipts separate; compare their exact-byte hashes to retained expectations.

Change only panel B’s second value from 17 to 23 and re-export. A retains its original subject and review. The prior B and composite reviews are stale even if both exports still meet the size requirements. Reuse A’s receipt only if its scope and exact subject still match, and obtain new reviews for B and the composite.

## Measure the final exports

1. Use a trusted preinstalled `pdfinfo` to read the proof’s page box and confirm it is an unrotated single page. This fixture uses a 200 mm wide page. Render the pinned proof with a trusted preinstalled `pdftoppm` at 254 dpi (10 pixels/mm). Measure the contiguous figure backing between the white margins. The expected footprint is 1,780 pixels (178 mm), within one pixel of tolerance. A 170 mm backing on the same page must fail even with an unchanged placement declaration.
2. Decode the corresponding PNG. The minimum width is `ceil(178 / 25.4 × 300) = 2103` pixels, and the fixture’s 40 mm height requires at least 473 pixels. A 2,102 × 473 PNG is about 299.95 effective ppi horizontally at placement and must fail, even if tagged at 300 dpi. Do not fix it by rewriting the density tag.
3. Compare marks at known positions in both outputs, including B’s revised mark and the blank gutter. Record the export digests, selected tool versions, measured width and pixel dimensions, and which receipts are current or stale. Passing geometry is not visual, scientific, accessibility, or submission approval.

## Replay from a source checkout

Set `FIGURE_PROOF_PDFINFO` and `FIGURE_PROOF_PDFTOPPM` to absolute paths of trusted installed Poppler executables. From the repository root, run:

```sh
node --test test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs
```

The in-memory replay also checks malformed input and intentionally defective exports. If either renderer variable is unset, the native measurement is reported as skipped, not passed; PNG and receipt checks can still run. The replay is a source test, not a bundled checker for arbitrary figures.
