# Local viva slide checks

The bundled paper and manifest below are synthetic. The deck is editable HTML or LaTeX. The slide IDs, note revisions, and evidence locators are case-local labels, not citations to a real paper.

## Checkout commands

From the checkout root, run `node --test test/research-viva-preparation/scripts/check-native-viva-slide-rendering-fixture.test.mjs`. The local native checks skip with an explicit `not-tested` reason unless opted in. In PowerShell, set these variables to your existing trusted absolute **local** paths, then rerun:

```powershell
$env:AIO_TEST_SCRATCH = 'C:\path\to\offline-scratch'
$env:AIO_TRUSTED_CHROMIUM = 'C:\path\to\chrome-headless-shell.exe'
$env:AIO_TEST_PDFLATEX = 'C:\path\to\pdflatex.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\path\to\pdftotext.exe'
$env:AIO_TEST_PDFTOPPM = 'C:\path\to\pdftoppm.exe'
node --test test/research-viva-preparation/scripts/check-native-viva-slide-rendering-fixture.test.mjs
```

Use an existing offline environment with a working Chromium sandbox and a preinstalled, usable pdfLaTeX format, article class and fonts. Use a dedicated scratch directory, not a browser profile. Each test creates and removes a fresh workspace; Chromium uses a new private headless profile, not an existing session. No downloads, installs, shell escape, Pages sync or uploads are part of these commands. Native invocation failures are test failures, not successful observations.

To emit an editable local copy, redirect the standard output of either command to a new file in your own scratch directory. The HTML command emits the clean local pack with an embedded inert asset; the LaTeX command emits the editable held talk, including its known defects and separate speaker-note pages.

```powershell
node skills/research-viva-preparation/scripts/check-native-viva-slide-rendering-fixture.mjs html
node skills/research-viva-preparation/scripts/check-native-viva-slide-rendering-fixture.mjs tex
```

## Expected observations

- `9de4f73b29e1`: five Chromium-laid-out slides show S3 twice, omit S4 and crop the S3 label. The six-slide held variant has the intended route and content revisions, but S3 has a stale note revision and cropped label; review readiness remains blocked.
- `58315773355f`: the editable pack preserves the claim locators and distinct Q&A backups. The good asset decodes in a local preview. Replacing it with a nonexistent local asset yields a failed readiness observation derived from Chromium's image state, even when Chromium exits successfully; no ready preview is promoted.
- `0bf169e30c62`: four main slots total 600 seconds, excluding backups. On result S3, the pdfLaTeX log and Poppler raster locate physical clipping; extracted text lacks the paper's unit and carries the older effect revision. A neighboring control caption fits on the page. Review leaves the input unchanged.
- `4f84b950d3fb`: the editable talk includes speaker notes. In the native PDF, the S3 note lacks its evidence citation and the effect card omits the comparator label. The same S3 caption and effect-revision findings apply; no particular presentation host is needed.

These are expected checks, not a verification record. A diagnostic is not approval. Human sight, projected readability, real rehearsal duration, assistive-technology use, Office import/export parity and a human evidence review remain open. If native prerequisites or observations are unavailable, those observations remain open as well.

## Bundled paper and manifest

```json
{
  "paper": {
    "revision":"paper-r2",
    "sections": {
      "S1":"Does a paper guide change the marker position on an empty box?",
      "S2":"We paired two empty boxes and measured marker movement.",
      "S4":"We did not test loaded boxes.",
      "B1":"We checked the scale against a marked card.",
      "B2":"Loaded boxes were outside the toy setup."
    },
    "effectRevision":"figure-r2","effect":"12","comparator":"Plain guide","comparison":"9","unit":"mm","locator":"Section 2 / Table 1 / Row A"
  },
  "slides": [
    {"id":"S1","title":"Paper guides on empty boxes","locator":"Section 1 / Paragraph 1","seconds":90,"note":"Introduce the toy question"},
    {"id":"S2","title":"Matched box setup","locator":"Section 2 / Paragraph 1","seconds":150,"note":"Describe the paired setup"},
    {"id":"S3","title":"Guide effect","locator":"Section 2 / Table 1 / Row A","seconds":210,"note":"Explain the measured difference"},
    {"id":"S4","title":"Limits of the setup","locator":"Section 3 / Paragraph 1","seconds":150,"note":"Do not generalize to loaded boxes"},
    {"id":"B1","title":"Backup calibration","locator":"Appendix A / Paragraph 1","seconds":null,"note":"Use for calibration questions"},
    {"id":"B2","title":"Backup exclusions","locator":"Appendix B / Paragraph 1","seconds":null,"note":"Use for exclusion questions"}
  ]
}
```
