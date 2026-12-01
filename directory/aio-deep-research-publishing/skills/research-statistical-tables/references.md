# research-statistical-tables references

Worked examples and method guides for the research-statistical-tables skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="baseline-denominators-and-linked-model-tables"></a>

## Fictional baseline and model tables

Use this contract for the local two-arm, two-model fixture only. As in the paired table renderer, the ledger is the source of truth, missing values are not zeros, and each view carries its source digest. The paired-summary and randomization exporters use different input formats and remain unchanged.

### Baseline table and callout

`baselineTable(cohort, expectedSha256)` takes a version-one `fictional-cohort` with rows keyed by unique IDs. Each row declares arm A or B, `minutes`, `points`, and `tray`. Use explicit `null` for missing values and declare all tray levels, including unused ones. Both arms must be present. The returned Markdown and structured counts show pooled and arm-specific totals, usable values, and missing values for each variable. Divide missing counts by that scope's total and tray-level counts by the usable tray N. With no usable trays, the percentage is undefined, not zero. Correlation uses only rows with both numeric values and labels that pairwise N separately; correlation is undefined with fewer than two pairs or no variation.

`baselineCallout(cohort, expectedSha256, { scope, level, language })` formats one tray cell in English (`en`) or Chinese (`zh`). The callout carries the cell identity, count, denominator and ledger digest. `auditCallout` rejects deviations from that same cell and rendering; it is not a general prose parser. For example, B has three rows but only one usable tray record, so the round-tray statement is 1/1, not 1/3.

### Linked model table and companion panels

`modelReview(ledger, expectedSha256, cohort, cohortSha256)` takes a version-one `fictional-model-review` pinned to the cohort digest. It reads two supplied model records, each with its own model ID, estimator, sample IDs and N, fixed-effects label, fit measure, uncertainty basis and two ordered term results. Clustered uncertainty requires the cluster label and count. The output keeps full numeric values in the structured table, formats estimates and SEs to two decimals in the LaTeX fragment text, and emits companion panel data keyed by panel label and model ID. The significance mark uses the supplied p value with a strict 0.05 cutoff; the fixture does not derive p values from SEs or fit models.

Use sample membership, not the equality of Ns, to decide whether columns report identical samples. Report each N and the overlap. The structured balance summary gives arm totals, usable minutes N and mean minutes within each model's sample. The rendered notes name the comparison group, sample difference, estimators and uncertainty bases. `auditModelReview` rebuilds the expected views from the pinned ledgers and rejects edits to table content, companion data or fragment text. It does not render a figure, invoke Stata or a notebook, compile a manuscript, measure typeset width, or verify vector export or readability.

### Checkout replay

Digests refer to UTF-8 bytes of `JSON.stringify` output with the fixture's key order. Pass the expected digest from the frozen input, never one regenerated from a candidate edit. From the repository root, replay the shared fixture with:

```sh
node --test test/research-statistical-tables/baseline-denominators-and-linked-model-tables.test.mjs
```

<a id="native-pdf-table-and-figure-compilation"></a>

## Native table compilation fixture

This checkout test takes two supplied fictional notebook-result records from the nearby statistical-table fixture. It reuses `modelReview` and pins the JSON digests of the cohort and ledger. It does not run a notebook, fit a model, or derive uncertainty estimates.

The test writes a dummy LaTeX manuscript, an included fragment with a two-model comparison and two model/balance panels, and a companion figure fragment. `pdflatex` must compile each control and seeded mutation into a fresh two-page PDF. `pdftotext` supplies the displayed rows and figure labels for comparison with independent expected values. Its first-page word boxes check the estimate and SE alignment; no saved PDF, output receipt, or source-only comparison substitutes for the native run.

### Expected assertions

| Criterion SHA-256 prefix | Expected native assertion |
| --- | --- |
| `8795261fc3c8` | Comparison estimate and SE pairs share a baseline across the two model columns and a right edge within each column. The compiled wrong-pair probe copies the main model's `0.80` and `0.20` to sensitivity; the review rejects it in both the comparison and the sensitivity panel. |
| `70dd0dd71f77` | Main has N=5 and no fixed effects; sensitivity has N=4 and shelf fixed effects. The comparison labels the sample difference and reports overlap N=3. A compiled probe substitutes N=5 for sensitivity and omits the sample note; the review flags both. |
| `ecc120cca867` | The dummy manuscript includes the same two-panel fragment. The extracted panel order, model IDs, Ns, and balance denominators (arm totals and usable-minutes counts) match the frozen records. |
| `ec878e4f608a` | The compiled main and sensitivity tables and the companion figure use matching panel/model IDs. Figure N, estimate, SE, and uncertainty labels agree with the respective table in the control. A separately compiled figure mutation changes the sensitivity N, first estimate/SE, and uncertainty basis while leaving the table intact; the review flags the changed figure rows. The marks use estimate plus or minus one SE, not confidence intervals. |
| `e8f9b2766422` | The compiled balance and model rows display the ledger's counts, means, estimates, SEs and fit values. Separate compiled probes omit the sensitivity estimator and uncertainty notes, respectively; the review flags each omission. |

**Shared consolidated assertion:** The rendered fixture retains model-specific N and uncertainty basis, and the native review rejects both a copied coefficient/SE pair and a silent sample shift.

### Checkout replay

From the repository root, set these PowerShell variables to explicitly selected, trusted **already installed** local paths. Replace the example values. Choose a disposable scratch parent other than a drive root. Use a configured MiKTeX installation with `article` and its standard fonts already available, and a preinstalled `pdftotext` with `-layout` and `-bbox` support. Do not download, install, or initialize tools as part of this replay.

```powershell
$env:AIO_TEST_PDFLATEX = 'C:\absolute\local\MiKTeX\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\absolute\local\Poppler\pdftotext.exe'
$env:AIO_TEST_PDF_SCRATCH = 'C:\absolute\local\disposable-scratch'
node --test test/research-statistical-tables/native-tail-table-compilation.test.mjs
```

The test uses fixed arguments, no shell, bounded process output and a timeout for each call. TeX installer, first-line overrides, and shell escape are disabled from the first invocation. Only the generated fixture is compiled. The test deletes its scratch subdirectory, not the selected parent.

Without all three variables, the native test is skipped and the observations remain open. An unsupported compiler, unavailable local dependency, or failed assertion does not supply native evidence. Human visual review (including figure mark placement, readability and print appearance), PDF tagging, and actual assistive-technology results remain open even if the extraction and geometry checks pass. These are expected assertions, not a verification record.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Fictional baseline and model tables](#baseline-denominators-and-linked-model-tables)
- [Native table compilation fixture](#native-pdf-table-and-figure-compilation)
