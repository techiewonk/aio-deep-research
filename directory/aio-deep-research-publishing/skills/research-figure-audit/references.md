# research-figure-audit references

Worked examples and method guides for the research-figure-audit skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="browser-pdf-accessibility-regression"></a>

## Figure accessibility regression review

Review the delivered HTML and PDF separately. Keep one row per artifact revision, task and locator. Record the criterion, method, observed status (`pass`, `fail`, or `not-tested`), evidence, severity for failures, and a repair and retest. An absent tool or unsupported observation is not a pass. This exercise is not a compliance review.

### Worked findings

The browser test uses Chromium keyboard input and computed styles on three pinned, light-theme synthetic builds. The PDF finding comes from a separate pinned, one-page synthetic companion; `pdfinfo -struct-text` checks the structure, not the visual layout or screen-reader output. Severity describes impact on these tasks, not conformance.

| Criterion and locator | Observed status and evidence | Severity | Repair and retest |
| --- | --- | --- | --- |
| WCAG 2.2 2.1.2, HTML `figure #inspect` → `#next` | **Fail**, A and C. From the focused Inspect control, Escape, Tab and Shift+Tab each left focus on `#inspect`. B allowed Tab to `#next` and Shift+Tab back. | High: blocks keyboard traversal | Remove the cancellation of native traversal. In a freshly pinned build, Tab onto the control, then verify forward and reverse traversal without a pointer. Repeat the full task: C shows why B's pass cannot be carried forward. |
| WCAG 2.2 4.1.2, HTML `figure #inspect` | **Fixed** in C. The keyboard-focusable button's computed accessibility name was empty in A and B; it was `Inspect totals` in C. | Medium in A/B: unnamed control | Keep a visible text label. Tab onto the control and verify the browser exposes the expected name on the new build. This is not a screen-reader test. |
| Screen-reader task, HTML `figure #inspect` | **Not tested**. Did not verify that a screen reader announces the control while the reader moves through the figure. A browser accessibility-tree name is not equivalent. | — | Record the screen reader, version and browser; navigate the figure and record the actual announcement. |
| WCAG 2.2 1.3.1, PDF page 1, Table 1, row 1 column 1 (`Day`) | **Fail**. Poppler 24.04.0 found `Document → Table → TR → TD` and no `TH`; the intended header was tagged as data. PDF SHA-256 `6ff6a19017bfd636f15a194d9e349ca24658e9a290bbaab0a4197c7f4a991830`. | Medium: the header role is missing | Correct the source table header and re-export. Pin the revised PDF, inspect the same cell for a `TH` and verify its column association. No repaired table was tested. |
| WCAG 2.2 1.4.3, HTML `#axis` and `#badge` (separate checks) | **Fail**, C. Each normal-size label resolved to opaque `#aaa` on `#fff`, **2.323:1** vs. **4.5:1**. Both were **15.910:1** on A and B. | Medium: axis text and badge are hard to read | Darken each treatment and recompute its ratio independently on the new pinned build. Use the displayed foreground and backing, not a palette token from an earlier revision. |
| WCAG 2.2 1.4.3, HTML `#pattern` | **Not tested**. The translucent repeating gradient over the light surface has no single supported backing value; no ratio was issued. | — | Evaluate the actual composited backgrounds behind the label, including the lowest contrast, or provide an opaque text backing and remeasure. |
| WCAG 2.2 1.4.1, HTML `#a`/`#b` lines and `#ka`/`#kb` legend keys | **Fail**, C, independently of text contrast. Browser geometry and presentation showed matched line shapes and matching solid styles with no distinguishing markers or line patterns. The separate legend maps the traces by color alone. | Medium: reader cannot identify the traces by their keys without color | Add dashes, markers or direct labels. With color removed, check that each trace still maps uniquely to its key. |

For the B→C comparison, use A only as relevant history: the button name failed in A and B and passed in C (**fixed**), the axis contrast passed in A and B and failed in C (**new**), and keyboard exit failed in A, passed in B, and failed again in C (**recurrent**). Do not classify a missing observation as a pass or a repair. The browser diagnostics bind each of these observations to the SHA-256 of the HTML build actually supplied to the browser.

### Replay in the source checkout

Opt in with absolute paths to a trusted preinstalled Chromium (`AIO_TRUSTED_CHROMIUM`) and an existing disposable local scratch directory (`AIO_CHROMIUM_SCRATCH`); the harness creates and removes its own profile. For the tagged PDF, select a trusted installed Poppler `pdfinfo` (`A11Y_PDFINFO`) and set `A11Y_TEST_TMPDIR` to disposable local scratch. From the repository root:

```text
node --test --test-name-pattern "observed figure accessibility|observed PDF tags" test/research-figure-audit/browser-figure-accessibility-regression.test.mjs test/research-submission-packaging/scripts/check-accessibility-provenance-and-remediation.test.mjs
```

A skipped run is not observation evidence. The contrast calculation uses browser-resolved opaque sRGB pairs, not anti-aliased pixel samples; the series check examines only the fixed specimen's trace and key styles and geometry. None of the steps establishes accessibility compliance.

<a id="clipped-two-panel-proof"></a>

## Clipped two-panel proof

One original synthetic ledger drives both panels. Panel A plots gain with supplied intervals; it does not estimate intervals from the delays. Panel B bins the pooled delays. Separate axes and explicit units make a legend disagreement observable without relying on color.

| Sample | Gain (dB) | Interval (dB) | Delays (ms) |
| --- | ---: | --- | --- |
| Flint | 3 | 1–4 | 0, 2, 3, 6 |
| Quartz | 5 | 3–6 | 1, 3, 4, 7 |

The counts for `[0,2)`, `[2,4)`, `[4,6)`, and `[6,8)` ms are `2, 3, 1, 2`.

### Run from the source checkout

Use Node.js 22 or later and trusted, preinstalled Poppler executables. Inspect the paths before setting them. The fixture uses the existing paired-panel test pattern: fixed in-memory PDFs, direct calls to the selected tools, and no installs or network access.

```powershell
Get-Command pdftoppm,pdfimages,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/clipped-two-panel-proof.test.mjs
```

If any tool path is unset, the rendering test explicitly skips; only the ledger, embedded sample and PDF byte pins are checked. A skip is **not** a rendering proof. With all three absolute paths set, tool invocation or measurement failures fail the test.

### Measured with Poppler 24.04.0

The run rendered all four one-page PDFs (288 × 144 pt, or 4 × 2 in) to 1200 × 600 grayscale PGMs at 300 dpi. Raster probes checked the visible interval caps and estimates, and the four histogram heights and gaps. Axis units remained `dB` and `ms` in every variant.

| Variant | `Quartz` suffix ink pixels | Legend units (A, B) | B image pixels | Effective PPI (x, y) | Only blocker |
| --- | ---: | --- | --- | --- | --- |
| Control | 162 | `dB`, `ms` | 400 × 200 | 300, 300 | None |
| Clipped label | 0 | `dB`, `ms` | 400 × 200 | 300, 300 | `clipped-label` |
| Swapped units | 162 | `ms`, `dB` | 400 × 200 | 300, 300 | `legend-unit-mismatch` |
| Low vertical resolution | 162 | `dB`, `ms` | 400 × 100 | 300, 150 | `effective-raster-resolution` |

- **Clipping:** Page 1, panel A, lower row label `Quartz`. The audit region is `[22,61,65,74]` pt (left, bottom, right, top; PDF origin at bottom left), and the seeded clip's right edge is at x = 49 pt. In the 300 dpi raster the audit region is `[91,291,271,346)` px (left/top inclusive, right/bottom exclusive; origin at top left). `pdftotext -layout` still extracted `Quartz`, but the suffix lost all ink. The prefix probe retained 883 ink pixels; all 238 changed pixels were confined to the suffix region, allowing a one-pixel tolerance at the clipping edge.
- **Legend disagreement:** Text extracted from the actual PDF showed both legends disagreeing with their own axis units. The rendered changes were confined to the two legend regions (1,015 pixels in each).
- **Resolution:** `pdfimages -list` measured the embedded image in panel B (PDF object 6), placed at 96 × 48 pt. The fixture requires at least 300 PPI on each axis. Only the vertical axis fell below that minimum, despite the unchanged page raster size and export DPI; 2,209 pixels changed, all inside that image placement.

The test asserts SHA-256 pins for the ledger, raw embedded samples and the four PDFs. Its TAP diagnostics record the SHA-256 of every rendered PGM, executable versions, measurements and warnings; render digests describe a run rather than requiring identical antialiasing across versions. The measured run logged missing display fonts for `Symbol` and `ArialUnicode`. The control and clip also received an on-screen preview check, not a human review receipt.

This proves the three isolated seeds in this fixture only. Physical print, placement in a typeset publication, and human final-size or accessibility review are **not tested**. This is not a detector for arbitrary PDFs or a publication sign-off.

<a id="empty-unavailable-display-parity"></a>

## Empty versus unavailable figure states

These three first-party HTML pages form a fixed, offline gauge-reading mock. A working filter can return no matching rows; a failed read cannot establish how many rows would match. Neither state is a measurement. The unfiltered page has one real zero **within this synthetic example**, so a test that merely forbids the digit zero everywhere is wrong.

| Page | Meaning | Reader's next action |
| --- | --- | --- |
| `empty.html` | Read succeeded; the Evening filter matched no readings. | **Clear the Evening filter** opens the unfiltered readings. |
| `unavailable.html` | Local gauge data could not be read; the match count is unknown. | **Show how to restore local data** reveals instructions without claiming recovery. |
| `all.html` | Read succeeded; Morning has a measured value of 0 mm. | **Filter to Evening** returns to the empty result. |

Save each HTML block under its heading's filename in the same disposable local folder. Copy just the code, ending with one LF; the fixed UTF-8 bytes of each page are pinned independently in the repository checks. No requests, credentials, or external assets are needed. Treat the pages as seeded snapshots, not a real data-loading system.

### empty.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: no matches</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}a{color:#15458b}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="empty">
<figcaption>Evening filter · rainfall (mm)</figcaption>
<p role="status">No readings match the Evening filter.</p>
<a id="next" href="all.html">Clear the Evening filter</a>
</figure>
</main>
</html>
```

### unavailable.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: local data unavailable</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="unavailable">
<figcaption>Evening filter · rainfall (mm)</figcaption>
<p role="alert">Local gauge data could not be read.</p>
<details><summary id="next">Show how to restore local data</summary>
<p id="help">Restore the saved gauge readings file, then reopen the figure.</p>
</details>
</figure>
</main>
</html>
```

### all.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: all readings</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}a{color:#15458b}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="observed">
<figcaption>All readings · rainfall (mm)</figcaption>
<p data-observation="morning">Morning: 0 mm</p>
<a id="next" href="empty.html">Filter to Evening</a>
</figure>
</main>
</html>
```

### Review procedure

1. At a narrow viewport (320 CSS pixels wide), read the caption, state message, and next action. Check that text wraps without clipping or horizontal scrolling. The two Evening views must remain distinguishable without relying on color or an icon.
2. Check that neither Evening view includes an observation, plotted mark, or substitute value. Confirm that only the unfiltered view shows the measured zero. A checked absence of matching rows and a failed source read are not interchangeable.
3. From each Evening view, Tab to the next action and press Enter. Clearing the filter must expose the unfiltered observation. Opening the recovery instructions must keep the unavailable state visible and must not create an observation. Repeat on the exact new bytes after any edit.

A rendered layout and keyboard check for these pages do not test a real data provider, assistive-technology announcements, or general accessibility conformance. Mark those checks as not tested.

<a id="figure-description-scale-bar-and-panel-records"></a>

## Audit synthetic figure descriptions, scale bars and panel records

Run from the checkout root:

```sh
node --test test/research-figure-audit/scripts/check-figure-description-scale-bar-and-panel-records.test.mjs
```

The checker accepts structured local records. The fixtures use fictional values, raw synthetic pixels and declared export bounds. They do not establish scientific support, accessibility conformance or release approval.

### Describe the sampled data without overstating it

`describeTwoSeries(ledger, draft)` checks a structured draft, not arbitrary prose. Supply ordered numeric sample positions (`x`), an `xUnit` and `yUnit`, two named `series` with one value per sample, and the source's explanation of the uncertainty display (`interval`). Compare the draft's `xUnit`, `yUnit`, `comparison`, ordered `trends` and `interval` to the ledger before translating them into publication prose. Keep units and the supported comparison in the description; include the uncertainty cue in the longer description. In the replay, A ends above B but dips between samples. The draft's steady-rise claim and omitted uncertainty cue are separate findings. Do not infer behavior between samples or significance from the endpoints.

### Measure the scale bar after export

`auditScaleBar({ source, calibration, crop, raster, bar })` checks an isolated horizontal white span on a black overlay row of an 8-bit grayscale raster. Bind the calibration to the exact source digest, verify the crop in source pixels, and calculate `bar length / units per source pixel × exported width / cropped width`. This replay accepts the explicit unit token `um` only, uniform scaling and an integer span; it fails closed outside those bounds. An offset crop changes the origin, not the pixel spacing. The raster is a row-major `Uint8Array` with a declared `[width, height]`; the bar record supplies the zero-based `row` and `start`. Compare the calculated span with the contiguous measured pixels and reject stray ink on the isolated row. The first geometry expects four pixels; the revised crop at twice the sampling density expects eight. A perfectly drawn bar does not override stale calibration or an unknown unit. Use a calibration record from the real instrument for empirical imagery; this fixture does not establish one.

### Keep panel findings and final-export review separate

`auditPanelRecords(ledger, panels)` expects exactly one panel per ledger ID. For each panel, check the source digest and declared `origin` against the independent ledger; an illustration also needs its own disclosure. Check `[x, y, width, height]` crop bounds against that panel's expected source dimensions. Preserve independent findings when repairing one panel: a repaired source assignment does not clear another panel's clipped range or change an unaffected panel's evidence.

For evidence panels, bind `title`, `unit`, `denominator` and `intervalMethod` in the legend to the same panel ID. `none shown` can be a known source-backed interval method description; a missing or unknown definition is not equivalent. `encodings` lists source marks that need an `errorBars` or `significance` definition. Leave a finding open if the underlying definition is missing, even if the draft supplies a plausible explanation.

Compare `extents.vector` and `extents.raster` to the expected values separately. `[0, 12]` excludes 15 even if a corresponding vector range includes it. These are **declared bounds**, not observed raster marks, measured label legibility, or an actual cross-format export comparison. The final-size gate must be rerun on the whole exact revised export at the required reading contexts, even if only the corrected panel was rebuilt. A machine finding can block review; an empty machine findings array cannot approve it. Reuse the existing receipt, scoped-composition and render checks instead of taking a second receipt or simulating a renderer:

```sh
node --test test/research-figure-audit/final-size-figure-review.test.mjs test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

Read the test skip diagnostics. The new fixture neither composes printable/screen exports nor tests a real multi-panel label or legend at a venue size. Keep those checks open when exact export evidence is absent.

### Keep media checks open without observations

A transcript and a caption track are separate evidence. Record timed caption gaps with segment start and end; record an unreachable control with its task and keyboard path on the delivered player. Record transcript availability independently. Use `not-tested` for audio-description review if the track or review setup is unavailable. This replay supplies no player playback or keyboard observation, so it closes no media finding.

<a id="figure-finding-priority-and-coverage"></a>

## Figure finding priority and coverage

Pin the export and its source separately, then inspect the complete figure at the intended placement. For each finding, record the reading task it affects, the criterion and observation, an export locator, a source or measurement locator, and a same-size retest. Keep separate problems separate even when they are nearby. A hash match says which bytes you checked, not what those bytes show.

### Four synthetic cases

These examples use a full 2.5 × 1.25 in SVG viewport sampled at 96 dpi (240 × 120 pixels). Pixel boxes below are `[x, y, width, height]` from the upper left. These are deliberately defective fixtures, not example plots to publish. The limits are fixture rules, not universal design standards.

| Case | Baseline evidence and disposition | Same-size recheck |
| --- | --- | --- |
| Colliding labels and indistinguishable series | In `encoding.svg`, the isolated masks for `#label-0` and `#label-1` share 18 dark pixels in `[26,23,20,18]`. Record this separately from series identity: the two trace crops and both key crops are pixel-identical, so neither trace can be uniquely matched to a key. Compare `ledger.json#/encoding/labels`, `/encoding/traces`, and `/encoding/keys` to their respective export objects. | Check for clear space between the labels. Compare the strokes in the plot and the key: A remains solid, B is dashed in both, and each trace now has only one match. |
| Illegible unit before decorative spacing | In `priority.svg`, the `ms` unit at `(102,105)` measures 1.090:1 against its adjacent backing, below 4.5:1. The 1 px gap between `#decoration-1` and `#decoration-2` fails a separate 3 px fixture rule. Keep the unit and spacing locators; fix the unit first because it carries meaning. | At the same size on revised bytes, the unit measures 17.928:1 and passes the contrast rule. The gap is still 1 px and remains open. Do not carry the old observation forward as current. |
| Two reports of one legend occlusion | In `occlusion.svg`, the same legend hides both 8 × 8 marks: 64 mark pixels are lost in each of `[94,42,8,8]` and `[118,52,8,8]` relative to a control. Report one occlusion with both export locators (`#legend` over `#mark-0` and `#mark-1`) and both source locators (`ledger.json#/occlusion/marks/0` and `/occlusion/marks/1`). Retain the 1 px decorative gap as a separate minor finding. | Recheck both probes for restoration of all mark pixels without sacrificing the legend. Merge reports only after confirming the export revision, placement, and underlying occluder are the same; preserve each observation. |
| Excluded row, overlapping labels, overstated title | In `coverage.svg`, no mark ink appears at the expected `#mark-c` box `[148,87,8,8]`; `ledger.json#/coverage/rows/2` records the exclusion but gives no reason. The masks for `#label-0` and `#label-1` share 18 dark pixels; retain both row-label source locators. The export `#title` says “All regional labs” but `/coverage/category` scopes the data to “North lab.” These are three findings, not one layout complaint. | Reconcile the absent row or disclose the reason for exclusion, remeasure both label masks, and check the visible title against the supported category. |

### Related full-size measurements

- The [placed PDF proof](#sized-label-and-contrast-proof) separately checks clipping and effective text size on page 1 at 2 × 1 in. The `BETA-END` suffix beyond the original x=177 pt clip has zero dark pixels even though text extraction returns the complete word. The corrected proof shows 715 suffix pixels in the same probe with the prefix intact. `AXIS` at `(110,48)` measures 5 pt from its extracted advance and reaches the fixture minimum of 7 pt in the revised proof. Both checks require fresh observations on the revised PDF at the same placement.
- The [full-viewport SVG proof](#full-size-missing-mark-proof) finds zero pixels at the expected high mark (64 in its positive control) and locates the clipped `HI` label at the right viewport edge (68 visible pixels, 48 more in the diagnostic overscan). It retains export and ledger locators even though the export, source, and caption all match their expected hashes. Overscan helps diagnose clipping; it does not replace the full-size export.

### Replay in a source checkout

Select trusted, preinstalled tools by absolute path: Python with PySide6 in `FIGURE_PROOF_QT_PYTHON`, and Poppler tools in `FIGURE_PROOF_PDFTOPPM`, `FIGURE_PROOF_PDFTOTEXT`, and `FIGURE_PROOF_PDFIMAGES`. The latter is for the separate two-width raster check. Set `FIGURE_PROOF_SCRATCH` to an existing scratch directory if needed. Run from the checkout root:

```text
node --test test/research-figure-audit/figure-finding-priority-and-coverage.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

Unselected renderers leave their checks `not-tested`; the byte-pin checks still run. The reference run used offscreen Qt SVG 6.9.2 and Poppler 24.04.0. The diagnostics bind observations to the exact synthetic inputs and rendered output. They are not a viewer receipt. An independent reading and accessibility review was not performed; record one separately on the delivered export rather than inferring it from these probes.

<a id="figure-hierarchy-retest"></a>

## Figure hierarchy retest

At final size, check what the figure asks the reader to look at first and what could be read incorrectly. Record the intended reading, what the baseline actually shows, a page position, priority, the baseline export digest, and what must change on retest. Keep the data and reading size fixed. Give high priority to a wrong association or hidden evidence; use medium when a competing element distracts but leaves the evidence readable.

### Same-size examples

Both fixed synthetic PDFs are one 432 × 324 pt page (6 × 4.5 in), rendered at 144 dpi to 864 × 648 pixels. Positions below are in PDF points from the bottom-left. The observations come from inspecting both renders; the numerical checks come from raster pixels and extracted word bounds. Neither is a measurement of where another reader looks first.

| Priority and locator | Intended reading and baseline observation | Correction and same-size retest |
| --- | --- | --- |
| **High — ambiguous caption**, page 1 item 1, between panels A and B | `Peak 24` belongs to A. The free-floating caption looks closer to B, suggesting the wrong panel. The raster panel edges bound a gutter from x=186 to 254; the caption center is x=227.18, 7.18 pt to the B side of the midpoint. Sampled bar heights give A a peak of 24 and B a peak of 16. | Put `A: Peak 24` directly under A. Check that the caption lies below and within A’s footprint with the explicit A prefix; the two sets of bar heights must stay the same. The revised caption and bars passed these checks. |
| **Medium — dominant legend**, page 1 item 2, right key crop `[300,131,417,195]` vs. left plot `[20,120,290,197]` | The Alpha/Beta trajectories should be the first comparison; the key should help decode them. The big dark key pulls attention from the plot. It has 26,531 dark pixels (gray code <100) versus the plot’s 3,811. This is a measure of graphic weight, not gaze. | Keep the two names and solid/dashed swatches in a quiet key; keep the direct labels and the plot unchanged. The revised key has 607 dark pixels versus 3,811 in the plot. Both labels fit, both swatches paint, and the plot’s trace-ink count is unchanged (3,232). |
| **High — decorative title hides data**, page 1 item 3, Alpha at visit 2 near `(145,78)` | Both trajectories should be visible. `PERFORMANCE` is the largest text in the figure and its white backing interrupts the solid Alpha trace. The Alpha crop `[142,75,148,81]` contains no trace-colored pixels. A separate probe registers the earlier Alpha segment and another registers Beta at visit 2. | Replace the banner with `3. Count by visit` above the plot. Check that the title is above the plot, the decorative title is gone, and Alpha ink is restored at visit 2 without losing Beta. The Alpha crop goes from 0 to 63 trace pixels; the earlier Alpha and visit-2 Beta probes stay at 63 and 35. |

For a separate placed-print check, use the [sized label and contrast proof](#sized-label-and-contrast-proof). At a fixed 2-inch placement on page 1, `AXIS` at `(110,48)` measures 5 pt against a 7 pt minimum, then 7 pt on the corrected PDF. `BETA-END` at `(160,84)` must be wholly visible: the initial clip at x=177 leaves no suffix ink beyond x=178; the corrected PDF restores 715 dark pixels in the suffix probe and retains the 525 in the prefix. Re-run both checks on the revised placed export, not just on the standalone figure or on extracted text. That proof pins its own baseline and corrected PDF; its evidence does not stand in for the hierarchy findings above.

### Reproduce from a checkout

Select the absolute paths of trusted, preinstalled `pdftoppm` and `pdftotext` in `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`. Then run from the checkout root:

```sh
node --test test/research-figure-audit/figure-hierarchy-retest.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs
```

Missing renderer selections leave the render tests `not-tested`; the PDF pin checks still run. To retain the hierarchy PDFs and rasters for inspection, set `FIGURE_HIERARCHY_SCRATCH` to an existing absolute scratch directory; the run prints the path of its new output directory. No source documents, installs, or network access are needed.

Reference run: local Poppler 24.04.0, `pdftoppm` for the rasters and `pdftotext -bbox` for word bounds. It warned about missing display fonts for `Symbol` and `ArialUnicode`; the hierarchy fixture uses Helvetica and Times-Bold, and the visual and measured checks ran. Raster hashes identify this run, not portable golden images across renderers or font installations.

| Export | PDF SHA-256 | Rendered PPM SHA-256 |
| --- | --- | --- |
| Baseline | `ae371296f4d58a5831116a2460fc816e7e1138a344340606adf8dce31e22e56f` | `54258098a82afa52786c7316cb64f0c3c2e8b0e28490b51d5d1850a8dd46a369` |
| Corrected | `d0660e4419f721466394af9294e1f1c3fd9bbb79c7b8306b20aa9b16f65e6dd2` | `47a295f9e3e9982758977786b1a610704e694c8f87e25f43ff4822c7db43e8d7` |

These checks are specific to fixed synthetic fixtures. A new export needs a fresh review at its intended size; these results do not establish reader behavior or certify accessibility.

<a id="figure-parity-and-export-evidence"></a>

## Figure parity and export evidence

Run the shared synthetic fixture from the checkout root: `node --test test/research-figure-audit/scripts/check-figure-parity-and-export-evidence.test.mjs`. Its imports from `scripts/check-figure-parity-and-export-evidence.mjs` are pure checks: they do not collect observations, launch a browser, render a PDF or authorize release.

### Compare an interactive supplement with its publication view

Use the interactive review procedure in this skill for keyboard access, zoom, focus and responsive layout. Add one ledger and compare **independently captured** display values rather than generating both sides of the comparison from the ledger at audit time. Pin the delivered bundle, ledger and static export separately. Keep the ledger's raw bytes and a separately established SHA-256 pin; if the source of record is CSV, keep its pin and document how the JSON ledger was derived. Keep stable point IDs, group, label, unit, numeric values, interval endpoints and a declared number of decimal places.

For each selection state, transcribe or extract the tooltip, chart rows, linked panel rows, exact fallback rows, caption and static publication rows from the delivered artifacts. Record each surface's ledger digest from the build or export manifest (never fill it in from the expected value). Record the artifact digest and locator alongside each capture. `figureParity` compares those six reports against the pinned ledger: the interactive surfaces follow the selected group, while the frozen publication view uses the full ledger. `group: null` is the cleared selection. Intervals and values must match as display strings, including trailing zeroes. Missing captures, different rows at the same count, value or precision drift, and stale publication ledgers are distinct findings. Zero findings do not prove the captures are authentic.

For a browser replay, retain actual browser/version, offline configuration and viewport evidence. At 320 px reach P03 using only the keyboard and compare its tooltip and fallback with the ledger; repeat P02 at 320 px and desktop and check clipping. Zoom and reset the figure, retaining the selected value; compare hover and keyboard access separately. At 360 px change group without a pointer and read the new chart, values and caption. Brush a seeded group and clear it, checking linked labels and counts before and after in both panels and the table. Recheck a deliberately changed tooltip and a refreshed build paired with a stale publication PDF on the exact artifacts. None of the browser, assistive-technology or PDF-render observations is supplied by the Node fixture.

### Reconcile positional composition

Use generic categories, not biological sequences. Supply ordered distinct single-letter categories and up to 40 numbered positions as a JSON table, with an explicit integer percentage point value for every declared category, including zero. `compositionProof` checks the raw table pin, reports missing categories and sums other than 100, and suppresses rendering on an invalid table. A valid proof returns the retained digest, column positions in input order, and a monochrome text figure whose columns run from 100 at the top to 1 at the bottom. Each glyph is one percentage point; category order is bottom to top and is independent of JSON key order. Compare the actual emitted segment heights by position and category. This is a composition check, not a biological logo or a publication rendering review.

### Separate scene, camera and export revisions

For an existing scene, retain exact source and export bytes, independently pin the source, and record in the receipt the export SHA-256, source SHA-256, scene units and camera eye/target. `sceneProvenance` checks these bindings and returns the recorded camera; camera movement need not change the source pin. A different source or a receipt copied from an earlier export is a separate finding. The fixture uses two abstract 3D points and serialized output records. It does not establish that a renderer used the recorded geometry, a camera, or a molecular structure.

### Audit disclosure and presentation exports separately

Inventory finished assets by ID and hash their exact export bytes. Supply the policy revision independently. Record the disclosure revision actually present in each export with the observed export digest; do not silently substitute the current policy. `disclosureWorklist` screens such records for a stale or missing binding. The fixture seeds one captioned SVG and one PDF with different disclosure revisions. The helper does not parse asset metadata, interpret policies or grant release authorization; the decision belongs to the owner.

For an actual poster, use the skill's final-size review on the pinned placed export and record limitation clipping with a page and location. Compare each caption's exhibit ID to the current asset manifest and retain the reviewed hashes. For an actual deck, pin the deck and toy source paper, map exhibits to the source page and label, and flag adaptations. Check for missing figures, unavailable widgets, broken links and orphan slides in the delivered version. Neither the exact poster nor the deck and its observations are part of this replay.

For static contrast reuse `node --test test/research-figure-audit/assets/theme-token-contrast-and-scoped-inventory.test.mjs`, which already compares the exact dark-theme tokens against 4.5:1. That result does not establish a visible or obscured focus state or reduced-motion behavior; leave those observations untested until measured.

<a id="font-and-physical-size-proof"></a>

## Font and physical-size proof

Test the final exports, not the plotting settings. This worked example uses original synthetic daily counts `6, 12, 9, 15`, one series, and the axis label `DAY 中`. The figure occupies the whole PDF page; the matching PNG is authored separately from the same data and geometry, not rasterized from Poppler's PDF output. The glyph drawings are synthetic, not assets from an installed font. The mock venue calls for **85 × 51 mm** (±0.1 mm on each axis), embedded PDF fonts, **3:1** minimum tick-to-background contrast, and **300 effective PPI** on each placed raster axis. Use the actual venue requirements for real submissions.

### Run from a source checkout

Set `FIGURE_PROOF_PDFTOPPM`, `FIGURE_PROOF_PDFTOTEXT`, and `FIGURE_PROOF_PDFFONTS` to absolute paths of trusted, preinstalled Poppler executables. Run from the checkout root:

```text
node --test test/research-figure-audit/font-and-physical-size-proof.test.mjs test/research-figure-audit/sized-label-and-contrast-proof.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs
```

No renderer is searched for, downloaded, or installed. If a Poppler selection is absent, the new PDF subtest records `not-tested`; the exact-byte and PNG tests still run. The existing placed legend/label proof needs `pdftoppm` and `pdftotext`. Tools receive only the generated PDF bytes on stdin, with page, time, and output bounds. The tests check independent, fixed SHA-256 expectations before measurement, then print the input hashes, observations, findings, and (for PDF) tool versions, derived-output hashes, and warnings.

### Measurements and retests

| Check | Reference finding | Retest on the new digest |
| --- | --- | --- |
| Intended `中` paints | In `bilingual-size` the PDF still extracts `DAY` and `中`; the Chinese code maps to a blank `.notdef` drawing. In both the rendered PDF and decoded PNG all four stroke probes read 255 (white); the control reads 25, and its two background probes stay white. | On page 1, repeat the stroke/background probes of the expected glyph at the label position, and verify legibility by eye. Extraction or an embedded font alone does not prove the glyph appears. |
| Physical size | Page 1 of `bilingual-size` is 226.771654 × 136.062992 pt (80 × 48 mm); decoding the paired PNG's `IHDR` and metre-based `pHYs` gives the same 80 × 48 mm. | Re-measure the delivered PDF page and PNG intrinsic dimensions. Aim for 85 × 51 mm on both axes, and confirm actual layout placement separately. The control PDF reads 240.944882 × 144.566929 pt. |
| PDF embedding | On the 85 mm `journal-font-ticks` and `journal-font-ppi` PDFs, `pdffonts` lists `Helvetica`, object 6 (`DAY`), as not embedded. The Chinese Type 3 drawing at object 7 is embedded. A viewer can still substitute for the unembedded font. | Run `pdffonts` again on the final PDF; require all used fonts embedded and visually inspect the labels. A PNG has baked pixels, not PDF font-embedding status. |
| Axis tick contrast | All three tick interiors on page 1 of `journal-font-ticks` measure `#cccccc` on `#ffffff` in the PDF render and paired PNG: **1.606:1**, below 3:1. Control ticks `#191919` on white measure **17.582:1**. | Re-sample each tick interior and nearby backing; recompute the sRGB relative-luminance ratio. Use the same final placement. |
| Placed raster resolution | The `journal-font-ppi` PNG decodes to 510 × 306 pixels. At 85 × 51 mm, `pixels × 25.4 / placed mm` is **152.4 PPI** on each axis. Control: 1020 × 612 pixels, **304.8 PPI**. | Export at adequate native resolution, then divide the actual pixel dimensions by the final placement in inches. Neither editing density metadata nor changing the PDF preview's render DPI adds source pixels. |

Probe coordinates use a 100 × 60 scene, origin at bottom left (100 units = 85 mm at target). The Chinese drawing occupies x=55–62, y=10–17; tick interiors are sampled at x=16, y=25.75, 37.75 and 49.75. In the PDF, multiply scene units by measured page width in points ÷ 100; in the PNG, map to decoded pixels and invert y. The test also checks all four fixed data marks still paint. Individual single-defect cases ensure that one failure does not mask another.

### Reference run and exact exports

Poppler 24.04.0: `pdftoppm` rendered page 1 at 304.8 dpi; `pdftotext -bbox` supplied page dimensions and label extraction; `pdffonts` reported embedding. The PNG test decoded the original PNG bytes in Node, checking chunk CRCs, density, pixel dimensions and image samples. The PDF renderer and extractor warned about unavailable display fonts `Symbol` and `ArialUnicode` on the Helvetica cases; those fonts are not referenced by the fixture, and the measurements completed. The following SHA-256 values identify the synthetic export bytes, not a generic pass for matching filenames or a requirement that every renderer produce identical derived output.

| Case | PDF SHA-256 | PNG SHA-256 |
| --- | --- | --- |
| Control | `541979c0c9d8dbf0f84b771776f08279d711d34a929d1ecf9ac7235ba34773ad` | `13dbf9fb6a91cf6e2dfdd994fc8b15ac8a8c88cd9fe418ecf9bb471f78cd7815` |
| Bilingual size | `a8db65330cb1afcc1fe87a5f18542bfbcbe8618f8cf64f5e395808062155ec20` | `47d8981fed8243575934274063f1e51535859f3339b322182243a48f2b7159b3` |
| Journal font and ticks | `e2b424040b8660a070d1ff6c131b7e38cbbd4797d6a4beb550abb8bc27517aeb` | `f9d4f392516a669c0e724efb0143f6a4d54bb4a687968b3f2ac8322ecad65de9` |
| Journal font and PPI | `38264ade0d930d005c5c01da936527154c901980d49b0391fdbb2a8e8a88496d` | `c2e531e01035e0b6f94b9b56f700585f244929433f7c5b2a6fa1cc67a2d4bcf6` |

For the separate pinned report of a clipped legend and undersized axis label, use the existing [sized label and contrast proof](#sized-label-and-contrast-proof). It measures `AXIS` at 5 pt against a 7 pt minimum and `BETA-END` with the suffix clipped on page 1; it then verifies 7 pt and restored suffix ink at the same placement on the revised PDF. Its receipt gate rejects stale bytes and does not treat machine measurements as a semantic review.

These probes are bounded to the known fixtures. They do not establish general Chinese font coverage, accessibility, or the meaning and legibility of arbitrary exports; a new export needs fresh measurements and a final-size review.

<a id="full-size-missing-mark-proof"></a>

## Full-size missing mark proof

Matching hashes establish that the audited bytes are the intended bytes, not that the intended export is correct. This bounded synthetic proof checks three separate failure modes: a missing mark and viewport-clipped label, label overlap outside a cropped capture, and raster undersampling at one of two print widths.

### Run the proof

Use Node.js 22 or later, a trusted preinstalled Python with PySide6/QtSvg for the SVG checks, and trusted preinstalled Poppler executables for the PDF check. Select the executable paths explicitly. The test does not install tools or use the network. Example from the repository root in PowerShell:

```powershell
$env:FIGURE_PROOF_QT_PYTHON = 'C:\absolute\path\to\python.exe'
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_SCRATCH = 'C:\absolute\path\to\existing\scratch'
& 'C:\absolute\path\to\node.exe' --test test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

The source-checkout test pins the generated fixtures and prints artifact hashes, tool versions, measurements, and locators in TAP diagnostics. Without the Python selection, both SVG measurements report `not-tested`; without both Poppler selections, the PDF measurement reports `not-tested`. An explicitly selected but failing tool is a test failure. The byte audit and receipt checks run without these optional tools.

### Observed results

**Missing mark and clipped label.** Qt 6.9.2 rendered the exact SVG at its declared 2.5 × 1.25 in size onto a 240 × 120 px canvas (96 samples/in). The existing byte checker reported `files-match` for the SVG, ledger and caption. The full rendering still had two visual defects. Boxes below use top-left pixel coordinates with exclusive right and bottom edges. An ink pixel is a grayscale sample below 128.

| Finding | Ledger locator | Export locator and measurement |
| --- | --- | --- |
| Missing mark | `ledger.json#/rows/1` (`hi`), panel A | `export.svg#panel-a`, expected `hi-mark` in `[156,58,164,66)`: 0 ink pixels vs. 64 in the positive control. The other mark still paints. |
| Clipped `HI` | `ledger.json#/rows/1/label`, panel A | `export.svg#hi-label`, intended box `[227,55,247,69)`, viewport ends at `x=240`: 68 ink pixels remain. A separately pinned overscan of the same outline agrees on the in-bounds pixels and reveals 48 ink pixels beyond the viewport. |

Exact defective SVG SHA-256: `bda0f44a99354027f19cd84ca35c8d91be8e97b71628714be92bb93f829b08f1`. Rendered grayscale samples: `03048dd2534d852e25e96876bcc60f293f32caa17ab9efb522f32beb9c71a65f`.

**Crop versus full-size overlap.** In a separate SVG, the cropped screenshot `[0,0,144,120)` matches the full rendering pixel for pixel where it has coverage. Neither label appears in the crop; this is `not-in-frame`, not a clean review. The full-size raster and separately rendered label masks locate 8 shared ink pixels within `[182,84,196,94)`. The source locators are `ledger.json#/overlap/0` and `ledger.json#/overlap/1`; the export locators are `overlap.svg#left-label-label` and `overlap.svg#right-label-label`. Full/cropped grayscale sample SHA-256 values: `548b242289f3cd4477b3e752a75973a66eccd5398a35fe654f34f590c33b953b` and `99a796df438cc086fbf42b9cecdf206ec306ee8b36ce1b76a9883ffdb39efa30`.

**Two-width raster evidence.** `pdftoppm` 24.04.0 rendered page 1 at 72 dpi for footprint checks. That sampling rate is not the image's effective resolution. `pdfimages -list` 24.04.0 returned the effective horizontal and vertical PPI for two draws of the same 360 × 180 px image (PDF object 5). The synthetic threshold is 300 effective PPI on both axes.

| Locator | Declared placement | Observed painted footprint at 72 dpi | Effective PPI (X/Y) | Result |
| --- | --- | --- | --- | --- |
| PDF page 1, image 0 | 1 × 0.5 in | 73 × 37 px | 360 / 360 | `pass` |
| PDF page 1, image 1 | 2 × 1 in | 145 × 73 px | 180 / 180 | `undersampled` |
| Same unplaced source samples | No physical size | Not rendered as a placement | Unknown | `unknown-physical-size` |

The paint probe allows one edge pixel of rasterization variance; it does not round the effective PPI from the painted footprint. PDF SHA-256: `193c80913dd1e181ed469053b28c2203751a2039974b6cdfa7cb923cd74f35b5`; page PGM SHA-256: `136ebc4bbba7da10e231b08bd9926d84c9d2ea7586918f7330a82c357cd503e4`.

### Independent review is still required

The existing final-size checker separately binds an `independent` view to each exact SVG and confirms the receipt is blocked as `not-tested`. No unprimed second reviewer, human reading-size inspection, physical print, publisher placement, or accessibility review was performed. The tests prove detection of the planted defects, not suitability of the figures. For a real figure, give an independent reviewer the complete placed export at the intended size, capture their observations before sharing the seeded findings or tool report, and record that review separately from the measurements.

<a id="grayscale-series-preview"></a>

## Synthetic final-size grayscale series preview

Two synthetic series have different colors but identical grayscale line and legend styles. Changing series B from solid to dashed makes both strokes identifiable by style, without changing the canvas size, data paths, colors, or legend layout.

From the repository root, run the fixed fixture with Node.js (no extra dependencies):

```sh
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs
```

The checker draws both versions at **600 × 360 px**, sized for **2 × 1.2 in at 300 pixels/in**. It draws directly into an 8-bit RGB pixel buffer with no antialiasing or resizing, then projects every pixel with `round(0.2126 × R + 0.7152 × G + 0.0722 × B)` on the encoded channels. This is a Rec. 709 luma-weighted grayscale proxy, not linear-light luminance, a print proof, or a simulation of specific color vision deficiencies.

Both original 6 px strokes are solid. In the RGB baseline, the red and blue strokes differ in all sampled columns. In grayscale, both inks become exactly 64 out of 255, and the two legend swatches match pixel-for-pixel. The curves have different shapes, but with identical swatches the grayscale baseline provides no way to map either curve to its legend label. In the revision, B uses a repeating 16-column ink / 12-column gap pattern in the plot and the legend; A remains solid. The checker compares pixel values at corresponding horizontal offsets along each stroke's centerline:

| Location | Columns per series | Baseline RGB differences | Baseline grayscale differences | Revised grayscale differences |
| --- | ---: | ---: | ---: | ---: |
| Plot trace | 464 | 464 | 0 | 192 |
| Legend swatch | 156 | 156 | 0 | 60 |

Swapping the colors of A and B leaves the revised grayscale raster byte-identical. The report gives SHA-256 digests of the complete raster files (header plus pixels); the focused test pins all four digests and checks sample pixels in the emitted files.

To inspect the images, save the binary output with a binary-safe shell and open the PPM/PGM files with a compatible local viewer. Use the original pixel grid, or place both grayscale images at the declared physical size for a print comparison; the files encode pixel dimensions but no physical DPI.

```sh
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster baseline-rgb > baseline.ppm
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster baseline-gray > baseline.pgm
node skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs --raster revised-gray > revised.pgm
```

A result of `synthetic-projection-demonstrated` applies only to this fixture and projection. Manual visual review of a figure in its final publication placement is `not-tested`. For an actual export, review the exact placed proof at its intended size and check whether readers can match each line to its label without color. Retest after any change to scaling, rasterization, print settings, or the artwork. Use separate checks for specific color vision deficiencies and other accessibility requirements.

<a id="interactive-accessibility"></a>

## Synthetic interactive figure review case

A local research figure updates its series when a group is selected. The caption names the measure and units, and the data view is meant to expose the values after filtering. Record the exact delivered build and test environment for each finding.

| Task | Observation in the illustrative first build | Required follow-up |
|---|---|---|
| Select another group with the keyboard and read its values | Focus reaches the selector, but individual values are only exposed on hover. | Provide a keyboard-operable equivalent. Retest the full task, not just focus order. |
| Confirm the selected group using a screen reader | Not tested; no supported screen reader was available. | Leave the check open and record the missing test environment. |
| Use the equivalent data view after filtering | Data view shows all groups while the plot shows only the selected group. | Verify that both views use the same selection, data, and units. |

A replacement build needs its own manifest. Do not close the first or third finding until the corresponding task is retested. Do not mark the screen-reader check as passed because the other changes were verified. These are synthetic review notes, not measured results or a conformance claim.

<a id="matrix-and-interval-display-parity"></a>

## Matrix and interval display parity

This bounded synthetic print exercise puts an annotated matrix and two analyses on a single proof page. The two analyses are a between-group mean comparison with supplied intervals and a separate longitudinal mean analysis with no supplied intervals. They are independent fixtures; the weekly means do not produce the grouped intervals.

```matrix-interval-fixture
{"matrix":{"rows":["R1","R2","R3"],"columns":["C1","C2","C3"],"cells":[[1,0,2],[null,4,5],[6,7,8]],"rowTrack":[["R2","Clay"],["R3","Flint"],["R1","Sand"]],"columnTrack":[["C3","East"],["C1","North"],["C2","West"]],"rowOrder":["R3","R1","R2"],"columnOrder":["C2","C3","C1"]},"grouped":{"aggregation":"mean","unit":"ms","interval":"90 percent CI","rows":[["A",4,2,7],["B",8,6,9]]},"time":{"aggregation":"mean","unit":"ms","weeks":[1,2,3,4],"rows":[["A",0,null,6,8],["B",2,4,3,null]]},"placementMm":127}
```

### What to check

- **Matrix:** Join annotation tracks by ID before ordering. The displayed rows are R3/Flint, R1/Sand, R2/Clay, and the columns are C2/West, C3/East, C1/North. Reject separately a stale row vector and a stale column vector, each with the other axis correct. The first cell of R1 is measured zero; the last cell of R2 is missing. The matrix uses an ordered gray ramp, printed values, and an X for missing.
- **Grouped comparison:** Read the table below as the source of the marks, not as a statistical procedure. Draw a point for each mean and a whisker from its supplied lower to upper bound. Verify the aggregation and units both in the model and on the printed proof. Reject a median label even when every point and bound is correct.
- **Longitudinal analysis:** Draw measured points only, joining only adjacent measured weeks. A/week 1 is zero; A/week 2 and B/week 4 are missing. Do not draw a line through the interior gap, add bounds, or promote a filled-in value to an observation. Group A uses circles and a solid line; B uses squares and a dashed line. Both are directly labeled.
- **Placed proof:** Check the actual panel frame on the page, not the page width or a copied metadata field. At 72 dpi a 127 mm placement spans 360 pixels between stroke centers on the generated proof (tolerance: 1 pixel). The wrong-width control scales the same figure to 114.3 mm inside the unchanged page. Both files must render; only the width check should fail for that control.

| Group | Mean (ms) | Supplied 90% CI (ms) | Week 1 mean (ms) | Week 2 | Week 3 | Week 4 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| A | 4 | 2–7 | 0 | missing | 6 | 8 |
| B | 8 | 6–9 | 2 | 4 | 3 | missing |

### Replay

Generate the proof locally from this skill directory with `node scripts/check-matrix-and-interval-display-parity.mjs` (binary PDF on stdout; capture it with a byte-preserving redirect). Inspect the exact proof at the intended placement size. For the automated render checks, set `ZERO_MISSING_PDFTOPPM` and `ZERO_MISSING_PDFTOTEXT` to the absolute paths of reviewed local Poppler executables. Without these, the model checks still run but do not establish the rendered placement or label checks. Use the existing [zero-versus-missing proof](references-2.md#zero-missing-plot-parity) for the additional distinction between an explicitly missing cell and an empty slot, and for row-level contributing IDs.

The exercise does not fit a model, compute intervals, do clustering, or check journal requirements. Raster placement checks and extracted labels do not certify type sizes, accessibility, or publisher acceptance. This is a static print exercise with a companion data table, not an interactive chart.

<a id="native-observed-keyboard-figure"></a>

## Native keyboard figure replay

This fixture checks whether a keyboard selection updates two figure panels, a value summary, a caption, and a table in the delivered local build. The generated pages contain only synthetic readings. The initial `P01` selection shows `P01 4 mm` and `P02 7 mm`; the `P03` selection should show `P03 12 mm` and `P04 15 mm`. A separately frozen SVG provides the static reference for `P03`.

### Run from the source checkout

Use Node.js 22 or later and a trusted, preinstalled Chromium executable. Supply absolute local paths to the executable and an existing disposable scratch directory. Neither command searches for Chromium or installs software.

```powershell
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\preinstalled\chromium.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\existing\disposable-scratch'
node --test test/research-figure-audit/scripts/check-native-observed-keyboard-figure.test.mjs
```

To print a JSON replay receipt from the same checker, run `node skills/research-figure-audit/scripts/check-native-observed-keyboard-figure.mjs` from the checkout. The test skips without both settings; the standalone checker requires both. A missing executable, browser error, or timeout is not a pass. The replay starts headless Chromium with a fresh private profile and a private DevTools pipe. It loads only fixed, CSP-constrained data pages, blocks external resource URLs, and applies offline network conditions before navigation. It does not open an existing browser session.

### Expected observations

| Criterion | Expected assertion |
| --- | --- |
| `8c997d3eee6f` | At 320 CSS px, Tab, Tab, Enter selects `P03` with a trusted keyboard activation. Both panels and the alternative table show the two `P03` rows. Tabbing to the first point reveals its ledger value. A tooltip-only mutation fails with `tooltip-mismatch`. |
| `5ca979db7366` | At 320 CSS px, the tooltip is initially hidden after selection. Both actual pointer hover and, in a separate replay, keyboard focus expose `P03 12 mm`. The table and ledger agree; `P03 99 mm` fails. |
| `7fd872123bad` | The offline 320 CSS px replay matches the frozen SVG and the table, not just the plotted mark. The test pins and reports the fixture, ledger, and static-reference digests. |
| `2aedbd3713a8` | At 360 CSS px with no horizontal overflow, a keyboard-only change from `P01` to `P03` updates both panels, the values summary, and the caption from the same local data. |
| `14550147daa2` | A build that starts on `P03` is rejected before any key is sent when the case requires `P01`. In the stale build, the keyboard selects `P03` and the panels update, but the table still shows the two `P01` rows; the receipt records an `alternate-view-values` failure with those actual rows and the expected `P03` rows. |

The receipt records the browser version, build digest, observed viewport, offline state, dispatched keys, and actual and expected values for failed assertions. The rows above are expectations, not observations from an acceptance run. Human usability and visual review, assistive technology, actual-user observations, and rights review were not run. This check does not establish accessibility conformance or approve a figure for publication.

<a id="paired-panel-composition-width"></a>

## Audit a paired-panel composition at its placed width

Measure the figure on the final PDF page, not the page itself. Check the delivered PNG’s decoded dimensions separately. A current review receipt, a matching file digest, or a 300 dpi metadata tag cannot substitute for either measurement.

### Bind each review to the artifacts it covers

In this synthetic exercise, panel A uses two ledger rows with values 7 and 13; panel B uses two rows with values 10 and 17. The grayscale marks encode those values as lengths in millimetres. Each panel subject binds its row IDs, values, and drawing geometry. The ordered composite manifest binds both panel subjects, the 178 × 40 mm placement, the 300 dpi target, and the exact PDF and PNG hashes. Keep the manifest and receipts separate; compare their exact-byte hashes to retained expectations.

Change only panel B’s second value from 17 to 23 and re-export. A retains its original subject and review. The prior B and composite reviews are stale even if both exports still meet the size requirements. Reuse A’s receipt only if its scope and exact subject still match, and obtain new reviews for B and the composite.

### Measure the final exports

1. Use a trusted preinstalled `pdfinfo` to read the proof’s page box and confirm it is an unrotated single page. This fixture uses a 200 mm wide page. Render the pinned proof with a trusted preinstalled `pdftoppm` at 254 dpi (10 pixels/mm). Measure the contiguous figure backing between the white margins. The expected footprint is 1,780 pixels (178 mm), within one pixel of tolerance. A 170 mm backing on the same page must fail even with an unchanged placement declaration.
2. Decode the corresponding PNG. The minimum width is `ceil(178 / 25.4 × 300) = 2103` pixels, and the fixture’s 40 mm height requires at least 473 pixels. A 2,102 × 473 PNG is about 299.95 effective ppi horizontally at placement and must fail, even if tagged at 300 dpi. Do not fix it by rewriting the density tag.
3. Compare marks at known positions in both outputs, including B’s revised mark and the blank gutter. Record the export digests, selected tool versions, measured width and pixel dimensions, and which receipts are current or stale. Passing geometry is not visual, scientific, accessibility, or submission approval.

### Replay from a source checkout

Set `FIGURE_PROOF_PDFINFO` and `FIGURE_PROOF_PDFTOPPM` to absolute paths of trusted installed Poppler executables. From the repository root, run:

```sh
node --test test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs
```

The in-memory replay also checks malformed input and intentionally defective exports. If either renderer variable is unset, the native measurement is reported as skipped, not passed; PNG and receipt checks can still run. The replay is a source test, not a bundled checker for arbitrary figures.

<a id="paired-panel-proof"></a>

## Paired-panel placement proof

This checkout test uses one synthetic ledger. Panel A plots a point estimate and supplied interval for each group; it does not estimate intervals from the durations. Panel B pools the same ledger's duration observations into four equal-width bins. The two panels have separate, labeled axes, so a swap in their legend units can be distinguished from a change in the underlying data.

| Group | Estimate (percentage points, `pp`) | Interval (pp) | Durations (minutes, `min`) |
| --- | ---: | ---: | --- |
| A | 1 | −1 to 3 | 1, 2, 3, 3, 6 |
| B | 2 | 1 to 4 | 2, 4, 4, 5, 7 |

| Duration bin (min, lower edge included) | [0, 2) | [2, 4) | [4, 6) | [6, 8) |
| --- | ---: | ---: | ---: | ---: |
| Count | 1 | 4 | 3 | 2 |

### Run from the source checkout

Use Node.js 22 or later and explicitly select trusted, preinstalled Poppler programs. Inspect the reported paths before assigning them; the test does not install or discover executables itself and does not use the network.

```powershell
Get-Command pdftoppm,pdfimages,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFIMAGES = 'C:\absolute\path\to\pdfimages.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/paired-panel-proof.test.mjs
```

If any of the three paths is unset, the placed-PDF/raster check is **not tested**; only the fixture and PDF byte pins are checked. With all three set, an invocation or measurement failure fails the test. The test only passes its own small, fixed synthetic PDFs to these programs.

### Measured result

Poppler 24.04.0 rendered page 1 of each exact PDF to a 1050 × 1500 grayscale PGM at 300 dpi. Panel A is vector; panel B has a grayscale image under vector text. Both panels have a nominal 144 × 96 pt footprint (2 × 1⅓ in). Measured footprints were `(225, 208, 600, 400)` for A and `(225, 850, 601, 401)` for B in all three runs, as top-left `x, y, width, height` in page pixels. The raster edge can extend one pixel past the nominal boundary; effective resolution comes from intrinsic image pixels and physical placement, not from the rendered page's 300 dpi setting or a rounded mask edge.

| Variant | Extracted legend units (A, B) | B image pixels | Effective PPI (x, y) | Audit result |
| --- | --- | --- | --- | --- |
| Reference | `pp`, `min` | 600 × 400 | 300, 300 | No blocker |
| Legend units swapped | `min`, `pp` | 600 × 400 | 300, 300 | `legend-unit-mismatch` only |
| Under-resolved image | `pp`, `min` | 600 × 200 | 300, 150 | `effective-raster-resolution` only |

The 300 PPI minimum applies to **both** axes of the embedded image. `pdfimages -list` measures image dimensions and effective PPI from the actual PDF placement. `pdftotext -layout` checks the actual legend and axis text in each panel. Raster probes check the interval caps, estimates, spans and gaps, and the four histogram heights and gaps. Against the reference page, the legend seed changed pixels only in the two legend regions (1,011 in each); the resolution seed changed pixels only inside the embedded image (3,336). All three rendered pages had the same size, so checking the page export DPI alone would have missed the resolution defect.

The test retains independent SHA-256 expectations for the ledger, intrinsic image bytes, and exact PDFs. TAP diagnostics identify the rendered PGM for each variant by SHA-256 and record tool versions, measurements, and warnings. The measured run logged missing display fonts for `Symbol` and `ArialUnicode`; the reference preview's Helvetica labels rendered without clipping or overlap at a screen preview size.

This is a local check of this two-panel fixture, not a generic PDF audit or a publisher-ready receipt. Physical print, typesetter placement, other plot families, and a human accessibility or final-size review are **not tested**.

<a id="pinned-figure-handoffs"></a>

## Check pinned figure handoffs

Use these offline checks alongside the figure identity, final-size and rights audits. The examples use fictional records. A structural match is not a render observation, an approval, or evidence of scientific support.

### Replay from the source checkout

```text
node --test test/research-figure-audit/scripts/check-pinned-figure-handoffs.test.mjs
```

The fixture uses only the Node standard library. `scripts/check-pinned-figure-handoffs.mjs` exports the in-memory checks below; each pinned input is `{ bytes: Buffer, sha256 }` and the expected pins must come from the intended handoff, not be regenerated from whatever files happen to be present. The helpers consume bounded, prepared records, not arbitrary external documents.

| Handoff | What to retain and what blocks |
| --- | --- |
| Extracted figure provenance | Pin the source page list, the intermediary receipt, and each extracted image. The receipt records the source digest and, for each extract, its 1-based page, slide ID and image digest. Match all three locators (in the fixture: pages 2, 4 and 5). A source edit stales the entire intermediary even if the extracted bytes did not change; re-extract from the new source and rebuild the receipt. The fixture extracts embedded SVG strings from a synthetic page list, not from a native presentation or TeX. |
| Label repair | Pin the exact block export and its authoritative label map. Match the stable block ID and exact garbled text before applying an unambiguous replacement. A repair log preserves the before/after text and the block ID; unmapped or ambiguous blocks remain unchanged and open. This prepares text blocks for repair, not a claim that the reconstructed text paints in a final SVG or PDF. |
| Plot estimates | Record the exact export, two positive tick values and their positions, the mark coordinates and visibility, plus the test tolerance set before recovery. Interpolate in log-value space and label every result `plot-estimate`; leave an obscured mark without a value. The fixture uses known coordinates from a synthetic SVG specimen, not a native rendering or recovery of original study data. |
| Shared component versions | Pin the expected component version map and each declared cross-figure inventory. Each inventory must identify its exact figure export digest. Report the conflicting figure, component, expected version and actual declared version. Do not infer the inventory from rights records or change their decisions. Use the existing rights worklist independently. |
| Manuscript insertion | Pin both candidate exports, the starting draft, the resulting draft and the selection handoff with both candidate dispositions. In the bounded fixture format, replace exactly one whole-line `@figure-slot(slot-id)` with `@figure(variant-id) [figure-label] Exact caption` on the same line. Reject a stale draft digest, a wrong placement, label or caption, and any `@figure(rejected-id)` reference, including in body text. No files are rewritten and no author approval is inferred. |

### Evidence to collect separately

- **Accessible schematic:** Record the editable source digest, exact delivered SVG digest, and target Markdown viewer and settings, including a scripts-disabled check. At a fixed viewport, locate each visible decision label and check for clipping or loss. Compare an ordered fallback against the source edges and their decision meanings, not just the node names; missing one transition leaves the check open. Existing placed-label proofs are not evidence for a new viewer or schematic.
- **Mixed-script output:** Reuse the existing font and physical-size proof for the missing-Han-glyph method. In the delivered mixed-script figure, also check the legend and the exact minus sign (`U+2212` when intended by the source). Record any font substitutions and locate missing glyphs after layout. A source string or extracted PDF text is not proof that the glyphs painted.
- **Slide staging:** Pin the entry document and all staged assets; inventory expected slides and exhibits by slide ID and element locator. In the local staged build, test figures, widget availability and internal destinations. Find orphan slides by walking internal navigation from the declared entry slide. Do not deploy as part of audit.
- **Interactive replay and export:** Reuse the existing interactive figure review. Pin both builds, the viewport, the input rows and the initial filter; reject a comparison if any starting context differs apart from the build revision. Record the keyboard task and both resulting selections, including exact tooltip and alternate-view values traced to source row IDs. Separately compare the static export with the declared default selection and its source rows. A successful load or matching screenshot does not prove the keyboard, alternate-view or export assertions.

The offline fixture does not make any of these separate observations. Leave them untested until evidence is collected against the relevant export and environment.

<a id="placed-grayscale-proof"></a>

## Measured grayscale placement proof

The [synthetic grayscale preview](#grayscale-series-preview) seeds a color-only conflict: A and B have different RGB inks, but the grayscale projection maps both to the same tone and both baseline strokes are solid. The revision leaves A solid and makes B dashed in both the plot and the legend. This PDF test checks that the conflict and the repair survive page placement.

From a source checkout, use Node.js 22 or later and explicitly select a trusted, already installed Poppler `pdftoppm`. No installation or network access is part of the test. For example, in PowerShell, inspect the path selected by `Get-Command` before setting it:

```powershell
Get-Command pdftoppm -CommandType Application | Select-Object Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
node --test test/research-figure-audit/scripts/check-grayscale-series-preview.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs test/research-figure-audit/placed-grayscale-proof.test.mjs
```

If `FIGURE_PROOF_PDFTOPPM` is unset, the rendering test explicitly skips as `not-tested`; generating the PDF and validating its receipt still run. A selected renderer that cannot run or whose output fails the measurement is a test failure, not a skip. The test can use an existing temporary directory selected by `FIGURE_PROOF_SCRATCH`; it cleans up its scratch files.

### What was measured

The test embeds the two pinned **600 × 360 px** grayscale rasters as PDF image streams on one 4 × 4 in page (baseline above revised). Each image is placed at exactly **144 × 86.4 pt (2 × 1.2 in)**. `pdftoppm 24.04.0` rasterized page 1 at **300 dpi**. The test scans the rendered white margins against the gray page to find both panel footprints, then samples the actual plot and legend pixels. It checks the solid A trace, matching grayscale ink where both strokes are present, and each recurring gap in B in the revision. It also checks for ink in both legend label areas.

| Panel | Rendered footprint: x, y, width, height (px) | Plot columns with different ink/gap cores | Legend columns with different ink/gap cores |
| --- | --- | ---: | ---: |
| Baseline | 300, 119, 601, 361 | 0 | 0 |
| Revised | 300, 600, 601, 361 | 128 | 40 |

The footprint coordinates start at the top left of the page. The PDF transforms are exact; Poppler's painted edges fall within one pixel of each nominal 600 × 360 footprint edge. The measurements report the actual rendered pixels, not a forced rounding to the nominal box. The line counts exclude two samples at each trace end and on either side of each dash transition, where rendering can mix ink and white. They are not the full source-grid counts reported by the standalone preview.

The TAP diagnostics bind the measured values to the renderer version, arguments, exact PDF and exact rendered PGM. The measured run above produced PDF SHA-256 `6365ee1c6f4ddc2d1ccb3d740e3bb7e304332f9f4290b1ad8441113df007ec53` and rendered PGM SHA-256 `63be789fc03836c9248dbc7298d91dcb46a3b654453be2fac6e6193d317d9cbf`. The existing final-size receipt checker separately binds both panel contexts to that same PDF hash and reports both manual views as `not-tested`. A changed PDF is rejected against the old receipt in the test.

### What was not reviewed

This is **measured synthetic PDF evidence**, not a visually observed proof. Human line-to-label matching at final size, display calibration, physical printing, the publisher's layout and print settings, and simulations of specific color vision deficiencies were not tested. For a real figure, inspect the exact placed proof at its intended size and record what the reviewer observed in the final-size receipt; do not use a synthetic measurement to mark a manual view as passed.

<a id="placed-native-panel-audit"></a>

## Native panel audit fixture

This checkout test generates fixed, first-party synthetic exports from a pinned row ledger. It compares native output, not a review receipt. The PDF/PGM probes follow the clipped two-panel and paired-panel composition tests; the keyboard probe follows the private DevTools-pipe test in `test/research-figure-audit/mobile-keyboard-observed-proof.test.mjs`.

### Run from the source checkout

Use Node.js 22 or later, trusted preinstalled Poppler tools, and existing absolute disposable scratch directories. Set only paths you have independently identified as trusted installed executables; the tests do not search `PATH`. Chromium is needed only for the interactive parity case.

```powershell
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:AIO_NATIVE_PANEL_SCRATCH = 'C:\absolute\path\to\existing\disposable-scratch'

# Optional: also enable the interactive parity case.
$env:AIO_TRUSTED_CHROMIUM = 'C:\absolute\path\to\preinstalled\chromium.exe'
$env:AIO_CHROMIUM_SCRATCH = 'C:\absolute\path\to\existing\disposable-browser-scratch'

node --test test/research-figure-audit/native-tail-panel-audit.test.mjs
```

Unset prerequisites skip the corresponding case and leave its native observations open. Bad paths or tool failures fail the opted-in case. Calls use fixed arguments, no shell, time limits, and bounded output. PDFs go through Poppler on stdin. Chromium opens only fixed generated data pages with a restrictive CSP, offline DevTools network settings, and a fresh private headless profile; it does not use an existing browser session. No downloads or installs are part of this check.

### Expected evidence

| Criterion | Original case | Consolidated case |
| --- | --- | --- |
| `cfcad635b361` | The vector PDF and its control raster show both observations in A and B. Narrowing only the raster export's B axis removes `P04` from the native pixels. | B presented with A's source digest is rejected. The clipped export loses only B's second mark; A's measured finding is unchanged. |
| `0606eb238ff3` | Native text extraction still matches all four mapped rows. Native pixels show no label ink for white-on-white B, and the page is 288 pt wide rather than 300 pt (4 in rather than 4⅙ in). Both issues block rendered approval. | The shared three-panel repair check rejects swapped source bytes and an out-of-bounds crop. It requires a new exact-build target and a new native composite render. |
| `39252d9f1114` | The three-panel composition agrees with the standalone A/B/C probes. On repair, only B is rerendered as a standalone panel; A/C's prior layers and measured findings are reused. The final composite is rendered anew, including the newly positioned `P03`. | Independent swapped-source and crop negatives both fail. The revised build digest differs, so the first build's review cannot stand in for review of the repaired artifact. |
| `a80e26d3fcec` | The refreshed browser reports `P03 12 mm` against a stale PDF that Poppler reads as `P03 10 mm`, so that pair is rejected. The matching revised PDF is the control. | At a 320 CSS-pixel viewport with offline networking, actual Tab and Enter input selects `P03`. The meter, visible tooltip, and selected-row fallback match the pinned ledger. Changing just the tooltip yields `tooltip-mismatch`. |

TAP diagnostics are intended to report the native tool versions, measured artifact hashes, page width, and browser observations. These are fixture-specific expectations, not observed results from authoring this test. No physical print or human sight review, publication approval, or assistive-technology result is established. Those observations remain open on the exact final build even if the automated checks pass.

<a id="plot-threshold-and-set-accounting"></a>

## Synthetic plot thresholds and set accounting

These fixtures exercise export provenance and arithmetic, not scientific significance or biological interpretation. Each fenced input has a separate SHA-256 pin in the local checker. The checker normalizes checkout line endings; tokens inside each block are canonical and whitespace is significant.

### Effect versus significance

Both exports use `effect` for x and `-log10(adjusted)` for y. A mark passes the declared cutoffs only if `abs(effect) >= 1.5` and `adjusted <= 0.01` (inclusive). An adjusted zero passes the significance cutoff and is plotted at `1e-5` for the axis transform only; an adjusted `NA` has no mark or label and is listed as omitted. Do not fall back to `raw`, and do not omit a row just because `raw` is `NA`. The inputs are restricted to toy decade values and are not a general numeric interchange format.

`Twin` labels start at the same offset from neighboring marks, so their text would overlap. The export separates them, prints their stable IDs, and attaches each leader to its own mark. Circles pass both cutoffs; squares do not. The ledger and exact test rows are the tabular counterpart to the static grayscale proof.

```threshold-label-ledger
id,label,effect,raw,adjusted
f01,Twin,1.5,0.1,0.01
f02,Twin,1.7,0.1,0.01
f03,-,-2.0,0.001,0.1
f04,-,-1.5,0.1,0
f05,-,2.0,0.001,NA
f06,-,1.0,NA,0.001
```

```threshold-export-ledger
id,label,effect,raw,adjusted
f11,Twin,-1.5,0.1,0.01
f12,Twin,-1.7,0.1,0.01
f13,-,2.0,0.0001,0.1
f14,-,1.5,NA,0
f15,-,-2.0,0,NA
f16,-,-1.0,0.001,0.001
```

### Exclusive set intersections

Deduplicate membership within each named set. Emit all seven nonempty membership patterns in fixed bit-mask order, including zero-count cells. A display filter keeps cells with at least two items; it does not change source totals or turn a hidden member into a different pattern.

```exclusive-membership-ledger
set,item
A,a1
A,a1
A,ab1
A,ab2
A,abc
B,b1
B,ab1
B,ab1
B,ab2
B,bc1
B,abc
C,c1
C,c2
C,bc1
C,abc
C,abc
```

### Parent shares

Shares use the sum of the immediate child counts as the denominator. Reconcile the declared parent count before returning any shares. No interactive taxonomy view is supplied or tested.

```parent-count-ledger
category,count
Parent,10
One,2
Two,3
Three,5
```

### Reproduce

Run `node --test test/research-figure-audit/scripts/check-plot-threshold-and-set-accounting.test.mjs`. For the independent raster and exported-text checks, also set `PLOT_ACCOUNTING_PDFTOPPM` and `PLOT_ACCOUNTING_PDFTOTEXT` to explicitly selected trusted absolute paths to installed Poppler executables. With neither set, the raster and text tests skip; a partial configuration is an error. The tests send only locally generated, bounded PDFs to these tools, never external or upstream content.

<a id="shared-plot-population-proof"></a>

## Shared plot population proof

This R33.07 checkout exercise compares a dot-and-density distribution of channel X with an X–Y relationship plot. Both use base-10 log coordinates and the same paired-complete, positive population, even though the distribution only plots X. Each dot and each scatter mark represents one row. The bars show count divided by `n × bin width`, not percent or a smoothed density estimate.

### Synthetic inputs

The ledger and both inclusion masks are pinned separately by SHA-256 in the test. The blocks use ASCII, LF, and a final LF. `NA` is missing; `0` in a mask means excluded by the selection rule, not missing. The drift mask is only used for the relationship view in the negative case.

```population-ledger
id,category,x,y
s01,alpha,1,10
s02,alpha,10,100
s03,alpha,10,1000
s04,beta,100,10
s05,alpha,10000,100
s06,alpha,0,10
s07,beta,10,-1
s08,beta,NA,10
s09,alpha,100,NA
s10,beta,1000,1000
s11,alpha,10,100
```

```population-mask
id,include
s01,1
s02,1
s03,1
s04,1
s05,1
s06,1
s07,1
s08,1
s09,1
s10,0
s11,0
```

```population-drift-mask
id,include
s01,1
s02,0
s03,1
s04,1
s05,1
s06,1
s07,1
s08,1
s09,1
s10,0
s11,1
```

### Expected reference result

Of 11 ledger rows, 9 are selected. Before either transform, remove rows with a missing channel (`s08` X, `s09` Y), then rows outside the log domain (`s06` X is zero, `s07` Y is negative). Both panels annotate `n=5`, `Alpha=4`, `Beta=1`. The valid high-X observation `s05` is not trimmed.

| ID | Distribution dot (log10 X) | Scatter (log10 X, log10 Y) | Density bin |
| --- | ---: | --- | --- |
| `s01` | 0 | (0, 1) | [0, 1) |
| `s02` | 1 | (1, 2) | [1, 2) |
| `s03` | 1 | (1, 3) | [1, 2) |
| `s04` | 2 | (2, 1) | [2, 3) |
| `s05` | 4 | (4, 2) | [4, 5) |

The half-open, unit-width bins from `[0, 1)` to `[4, 5)` have counts `1, 2, 1, 0, 1` and densities `0.2, 0.4, 0.2, 0, 0.2`. Stack the two equal-X dots rather than drawing them on top of one another. A fully included row contributes exactly one dot, one scatter mark, and `1/5` density in its bin. The drift exchanges `s02` for `s11`: category, raw coordinates, transformed coordinates, annotation counts and plotted geometry stay the same. Only an exact-ID check distinguishes the populations. It reports missing `s02` and unexpected `s11` at both the selected-row and contributing-mark stages.

### Run from the source checkout

```powershell
node --test test/research-figure-audit/assets/shared-plot-population-proof.test.mjs
```

The model and mask-drift assertions always run. To exercise a real synthetic render, explicitly set both variables to absolute paths of reviewed, preinstalled Poppler programs. Check the resolved paths before selecting them; the test does not install or discover executables.

```powershell
Get-Command pdftoppm,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/assets/shared-plot-population-proof.test.mjs
```

If neither variable is set, the render check is skipped; a partial or failing configuration fails the render test. Both programs only receive a generated, bounded synthetic PDF via stdin. The raster check verifies dot, scatter and density geometry, including the empty bin and the repeated-X dots. Text extraction separately checks the PDF annotations. The matching PDF bytes in the two variants are intentional; the source trace, not the rendered pixels, detects this mask drift.

### Observed local run

Poppler 24.04.0 rendered the pinned PDF (`b77a222b470b86391b69af349707d6fa0daa0c0669c307505383e6fecf0a57dd`) to a 620 × 294 PGM (`264dafae8c7e01b27428083b0fb8b659e52f5adcd6f5326dc2b0e66ee8ec2df2`). It matched five marks in each panel and four nonzero density bars. Text extraction matched both panel counts and the shared exclusion note. The run warned that `Symbol` and `ArialUnicode` display fonts were unavailable; the Helvetica labels were legible in a separate 930 × 441 preview of the same PDF.

This is a bounded local replay, not evidence for other plotting libraries, accessibility, print placement or a publisher-ready receipt. TAP output reports execution and hashes, not a human review or a release decision.

<a id="sized-label-and-contrast-proof"></a>

## Sized label and contrast proof

This recipe exercises four distinct findings on one fixed synthetic PDF and retests them on a corrected PDF at the same placement. It does not review a manuscript, certify accessibility, or validate an arbitrary PDF. The test builds both PDFs from fixed drawing commands; no TeX, external source, or data is needed.

### Run locally

Select trusted, preinstalled `pdftoppm` and `pdftotext` via their absolute paths in `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`. Optionally set `FIGURE_PROOF_SCRATCH` to an existing scratch directory. Run `test/research-figure-audit/sized-label-and-contrast-proof.test.mjs` using the trusted local Node executable with `--test`. Missing selections skip the render test as `not-tested`; they do not skip the PDF pin and receipt-gate test. The render test streams only the two fixtures to the tools, selects page 1, bounds output and execution time, and logs PDF, raster and text-extraction hashes with tool versions and warnings.

Page 1 is 288 × 144 pt. The figure occupies `[72,36,216,108]` pt (2 × 1 in); raster samples on both sides of the four edges check that placement. Locators below use PDF points from bottom-left; `pdftotext -bbox` reports bounds from top-left. At 288 dpi the renderer produces a 1152 × 576 RGB PPM (four pixels per point).

### Measurements and retest rules

| Check | Page 1 locator and baseline observation | Same-placement retest and observed result |
| --- | --- | --- |
| Axis label ≥ 7 pt (synthetic rule) | `AXIS` baseline (110,48). Its extracted 11.395 pt advance divided by the Helvetica `AXIS` advance of 2.279 em gives **5 pt**. Raster ink confirms the label paints; glyph ink height is not font size. | Repeat extraction and check ink at the same locator. Advance 15.953 pt gives **7 pt**; ink remains visible. |
| Entire legend visible | `BETA-END` baseline (160,84); clipping edge x=177. Extraction retains the whole word to x=200.448, but the render has 525 dark pixels in the prefix probe `[160,81,176,91]` and none in the suffix `[178,81,213,91]`. | Keep the prefix and recover the suffix inside the figure. Right clip x=213 contains the extracted bounds; the same probes found 525 and 715 dark pixels. |
| Fitted text contrast ≥ 4.5:1 (synthetic rule) | `FIT` crop `[79,91,109,104]`, adjacent backing at (108,100). Sampled glyph interior `#aaaaaa` on `#ffffff` yields **2.323:1** using relative sRGB luminance. | Re-sample the fitted pair and recompute the ratio. `#191919` on `#ffffff` yields **17.582:1**. |
| Match the upper trace to its legend key without color | Plot x=90–134 at y=63 (Alpha) and 73 (Beta); keys x=138–156 at y=98 (Alpha) and 86 (Beta). The solid strokes have no markers. Sampled `#506070` and `#51606f` have relative luminances 0.1124106763 and 0.1126276974. Both project to sRGB gray code 94 at 8 bits. Translated plot and key crops are identical in that projection, so either assignment fits the non-color encoding. The unrounded luminances are close, not mathematically equal. | Verify non-color identity in both locations, not just a palette change. The Beta trace and key have matching dash gaps; the Alpha trace and key remain solid. |

### Evidence scope and revision binding

Reference run: local Poppler 24.04.0, RGB and bbox output from both revisions. The tool emitted display-font warnings for `Symbol` and `ArialUnicode`; the fixture references Helvetica only and all glyph/pixel checks ran. Derived-output hashes below identify this run, not portable golden images across renderers or font installations.

| Revision | PDF SHA-256 | Render PPM SHA-256 | Extracted bbox SHA-256 |
| --- | --- | --- | --- |
| Baseline | `72f71fb14156b7be003426f8c85c9202fef01568c86ead583ff847e7b127572c` | `042157e481382dc5cd556e3ea47eea8f8a5304bac1588a99ca343db6968c0a29` | `9755ed891c1b69e990d111f0c3e99c9eddad88383e2b5fd28f4ea61051545556` |
| Corrected | `4bb65197d928057a6bbf283029965ae95776a9b3a5ac0608ba3a49c4559ef7d1` | `f0f5a3c58d62f88fe9dbd01928af09335187d8ca0929086d826f085dc48e05c5` | `41e6999e6bd6960f7d1ba24afd860c87cf81396295a88a41ab925c5f8249c509` |

The baseline has four machine findings despite an exact PDF hash match. None recur in measurements on the corrected PDF. The baseline findings are stale for the new bytes; the test also uses the existing final-size receipt checker to verify that a baseline receipt is rejected with `figure-digest-mismatch` even at identical dimensions. The visual/semantic receipt remains `not-tested` on both revisions. These fixed pixel and metric checks do not review whether the labeling conveys the intended meaning, whether captions are adequate, or whether a real export is accessible. A changed export needs fresh measurements and its own semantic review.

<a id="svg-label-contrast-and-series-identity"></a>

## Contrast and series identity in a synthetic SVG

Audit these findings separately: **Can I read the label on its actual background?** and **Can I match a trace to its legend entry without relying on hue?** Fixing one does not fix the other.

The fixture uses three synthetic paper-count series. The opaque white panel supplies the background for the `Paper count` label. Its foreground changes from `#aaaaaa` (2.32:1, fail) to `#222222` (15.91:1, pass) against a 4.5:1 threshold; neither change affects the data or line styles. The separate `Review note` sits over a translucent gradient with no specified backing surface. Leave its contrast **not tested** in every variant; do not assume a white canvas or use one gradient stop as the background.

For series identity, A (`#b82020`) and B (`#186d2e`) differ in hue but their relative luminances differ by only 0.000011. A local palette simulation also flagged this pair for reduced deutan separation (OKLab distance 6.3 on a ×100 scale). In the initial export, A and B both use solid strokes, so the line/legend match has no non-color cue for that pair. C already uses a `2 4` dot pattern. In the revised export, B uses `10 5` dashes in both the trace and the key; A remains solid and C remains dotted. The three series now have distinct stroke patterns. The coordinates and palette are unchanged.

| Synthetic export | Flat label | Hue-independent identity | SVG SHA-256 |
| --- | --- | --- | --- |
| Initial | Fail | Fail | `289b721015b01cd1402055f00054e1d9cc0d455a19ccd2ca69554b418049a787` |
| Stroke repair only | Fail | Pass | `764e608fc169cb54c6df07178cb23d358b2849e4ca8bcd1a8cd81a590c75667f` |
| Label repair only | Pass | Fail | `a05911ca2410c7377c5a7ddddbd303858a9f48f4b5fdfef856cc5a69a6913e44` |
| Both repairs | Pass | Pass | `49d8c409481412e4cd47ecd0c3b82e7b6f91550b02ec75f88c1095d86c5640c8` |

In a source checkout, run `node --test test/research-figure-audit/svg-label-contrast-and-series-identity.test.mjs` to generate the four SVGs in memory and replay the observations. Check the emitted digests before comparing results. The test reads the serialized colors, points and stroke patterns. It does not measure glyphs after rendering, test human perception, or check the final placement. On a delivered figure, inspect the placed raster or export at its intended size and record which background actually composites beneath each label.

The interactive figure, tooltip, filter and static-default checks are separate and were not run here.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Contrast and series identity in a synthetic SVG](#svg-label-contrast-and-series-identity)
- [Synthetic theme and inventory checks](#theme-token-contrast-and-scoped-inventory)
- [Figure accessibility regression review](#browser-pdf-accessibility-regression)
- [Check pinned figure handoffs](#pinned-figure-handoffs)
- [Figure parity and export evidence](#figure-parity-and-export-evidence)
- [Audit synthetic figure descriptions, scale bars and panel records](#figure-description-scale-bar-and-panel-records)
- [Native panel audit fixture](#placed-native-panel-audit)
- [Native keyboard figure replay](#native-observed-keyboard-figure)

<a id="theme-token-contrast-and-scoped-inventory"></a>

## Synthetic theme and inventory checks

### Declared theme tokens

Check the two named tokens together, not against a default page background. This fixture uses opaque sRGB and a **4.5:1** threshold for normal-sized text. The scope is the chart's `Depth (mm)` label in the default state; runtime focus appearance is **not tested**. Compare against the unrounded ratio.

| Theme | Foreground `--figure-label` | Background `--figure-surface` | Expected |
| --- | --- | --- | --- |
| Light | `#262626` | `#ffffff` | Pass |
| Dark | `#303030` | `#202020` | Fail |

The light pair is 15.1335:1; the dark pair is 1.2345:1.

For an sRGB channel normalized to 0–1, use `c / 12.92` at or below `0.04045`, otherwise `((c + 0.055) / 1.055) ** 2.4`. Weight the linear channels by `0.2126`, `0.7152`, `0.0722`. Contrast is `(lighter + 0.05) / (darker + 0.05)`. Do not assign a ratio to transparent paint over an unknown backing color: report **not tested**, not pass or fail.

### Compare a read-only approved inventory

Use a separate, digest-pinned approved manifest and declare the exact directory in scope before inspection. In a disposable local workspace, use only regular direct children of `figures/`; do not walk the workspace or follow links. Keep `excluded/` outside the scanned directory.

| Path within `figures/` | Approved bytes (UTF-8, no newline) | Current bytes | Expected |
| --- | --- | --- | --- |
| `new.txt` | Absent | `new` | Added |
| `old.txt` | `retired` | Absent | Removed |
| `plot.txt` | `draft` | `revised` | Changed |
| `same.txt` | `steady` | `steady` | No finding |

Index SHA-256 digests by exact filename and compare the union of approved and current names. A change in `excluded/private.txt` is not a finding, and that file must not be inspected by the comparator. Report differences and the scope separately. Compare the approved manifest bytes before and after the run; never refresh or normalize it in place as part of triage.

### Compare the two inline SVG placements

At 360 × 180 px, place the same horizontal bar chart group over each opaque theme surface. The synthetic `Depth (mm)` values are A = 4 and B = 7; the horizontal scale uses 18 px/mm. The visible source line reads `Source: synthetic tray readings`. The expected raster bar widths are 72 and 126 px in both builds. Check raster ink in the source line's own region (a render with that line removed is the negative control). Equal data, units and provenance do not clear the dark theme: the `Depth (mm)` label fails its contrast criterion there. Only the fixed optical and semantic observations above are tested; no HTML browser, reading order, assistive technology, or interactive states are implied by a standalone SVG render.

For a second contrast check at the same intended size, remove the dark backing rectangle without assigning any replacement color. Confirm an alpha-zero pixel beside the label and report the contrast of that placement as **not tested**. Separately, the [placed PDF contrast proof](#sized-label-and-contrast-proof) measures a low-contrast label and a hue-only series as distinct failures, with controls that restore label contrast and add dash signatures. Restoring contrast alone does not restore series identification.
