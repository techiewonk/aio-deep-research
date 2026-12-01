# Synthetic HTML accessibility observations

This exercise checks five exact revisions of a fictional research supplement. It reads static HTML source and calculates contrast from declared colors. It does not render the page, inspect a browser accessibility tree, or test keyboard or screen-reader use. It is not a WCAG conformance or release determination.

## Run locally

From the skill directory, use a trusted, preinstalled Node.js runtime. No dependencies, browser, or network are needed. The [observer](../scripts/check-synthetic-document-accessibility-observations.mjs) accepts only the five built-in revision names and verifies their SHA-256 pins before scanning. It neither opens supplied files nor executes the HTML or embedded images.

```sh
node scripts/check-synthetic-document-accessibility-observations.mjs baseline
node scripts/check-synthetic-document-accessibility-observations.mjs revision
node scripts/check-synthetic-document-accessibility-observations.mjs structure
node scripts/check-synthetic-document-accessibility-observations.mjs corrected
node scripts/check-synthetic-document-accessibility-observations.mjs unsupported
```

The JSON reports the artifact digest, locators, observations, and coverage. Exit `1` means scoped findings, `2` means a scanner or invocation error, and `0` means no findings in the checks performed. Even with exit `0`, the two manual checks are `not-run` and excluded from tested coverage.

## What the source shows

| Check | Observation |
| --- | --- |
| Native button name (`4.1.2`, high) | The revision introduces one unnamed button at `#switch-view`: the baseline's text label is gone and there is no other source for a name in this fixture. |
| Native heading structure (`1.3.1` heuristic, medium) | The baseline jumps from `h1` to `h3` at `#results`; the revision changes it to `h2`. A skipped level is a structure-review signal, not by itself a conformance verdict. |
| Image alternatives (`1.1.1`, medium for the substantive omission) | Empty `alt` is appropriate for `#ornament`, which is decorative. For `#counts-plot`, “Plot” and its generic caption omit the figure's result: counts rise from 2 at dawn to 8 at dusk. The corrected fixture states that result in `alt`. This is a fixture-specific check, not a general test of alt-text quality. |
| Normal-text contrast (`1.4.3`, medium) | Baseline and revision measure **2.32:1** for `#aaaaaa` on `#ffffff` at `#sampling-note`, below the 4.5:1 threshold. The corrected pair (`#595959` on `#ffffff`) measures **7.00:1**. These ratios use the declared opaque sRGB colors, not rendered pixels or browser-computed styles. |

The `structure` fixture isolates the skipped heading and missing plot alternative. Those are its only findings; the decorative image produces none.

## Compare revisions without erasing gaps

Replaying the observations in the [retest checker](../scripts/check-document-accessibility-retest.mjs) with receipts bound to the exact HTML and plan yields one introduction (the button name) and one resolution (the heading); the plot alternative and contrast findings carry forward. The retest checker reconciles the receipts; it does not make those observations itself.

In the separate `unsupported` fixture, `currentColor` is outside the observer's limited color grammar. The contrast check records `scan-failed` and no measurement. That receipt blocks the retest and cannot resolve the earlier contrast finding. Keyboard and screen-reader use remain `not-run`, not passed, in every fixture. For a real submission, record those manual results separately on the exact export in the required environment.
