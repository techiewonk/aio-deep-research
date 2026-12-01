# research-viva-preparation references

Worked examples and method guides for the research-viva-preparation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="editable-viva-pack-and-stage-reconciliation"></a>

## Offline viva slide pack

Use this exercise after freezing the thesis and preparing the evidence-linked defense brief. Start with the checkout commands below. The only built-in source is a fictional three-page paper record about sorting cards; its `reviewed` rows are exercise inputs, not evidence of any human review. No PDF extraction or conversion takes place.

```sh
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs deck > viva-deck.html
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs handout > viva-handout.html
node skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs notes > viva-private-notes.json
node skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs > viva-seven-minute.tex
node --test test/research-viva-preparation/editable-viva-pack-and-stage-reconciliation.test.mjs
```

The first command returns a build receipt and a slide-to-page/locator/figure/caption index. The two HTML outputs are standalone editable text files, with no remote dependencies. Keep the speaker cue JSON separate from viewing files. Keep the editable plan as the source of truth: after changing it, rebuild the outputs and obtain a new receipt. The separate fixed seven-minute Beamer example remains useful for its thesis-linked cue and backup conventions; emitting TeX is not compiling it.

For the ordinary single-result, reviewed PNG deck path, reuse the checkout's build and verify commands instead. Run these in a writable exercise checkout with an unused output directory name:

```sh
node skills/research-deck-assembly/scripts/deck.mjs build skills/research-deck-assembly/assets/synthetic outline.json notes.json example-deck
node skills/research-deck-assembly/scripts/deck.mjs verify skills/research-deck-assembly/assets/synthetic outline.json notes.json example-deck
```

### Author and reconcile

1. Select claims by their exact page locator. Keep an unreviewed or unmapped claim out of the built deck and report its omission. Keep the result label, interval and unit intact. Compare a slide's selected figure revision with the figure in the fixed register and hash the supplied bytes before use. The figure may be reused, but an unlinked caption or missing figure bytes cannot clear preflight. On a block the CLI emits a receipt in `receipt` mode, exits nonzero, and emits no deck, handout or notes in those output modes. This is a failed preflight, not a failed render.
2. Keep the main route first, and keep unbudgeted Q&A slides in the backup section. Compare the total of main-route note durations to the target, not the number of slides or the duration of the appendix. These are planned seconds, not measured speech.
3. Reconcile a candidate receipt with the exact source, ordered IDs, evidence rows, note records, and generated files. For the staged slide, the handout must name the final stage and map it to the same caption. A current slide does not make a separately versioned note or an earlier export current.
4. Keep presentation readiness held. An emitted file is not an observed preview. Open the exact files offline to check stage controls with a keyboard, a narrow window and the final-stage fallback. For any PDF or PPTX deliverable, separately observe actual page/frame order, units, notes on reopen, and clipping at the intended size. Record observations against the exact files rather than carrying them forward from a prior export. This exercise performs no render, accessibility assessment, authorization check, upload or delivery.

### Fictional packet

`assetText` is inline, inert fixture content, not a file path. The six main slides plus one backup share the same page register. A future edit that adds an unsupported claim, removes figure bytes, or changes an interval should not silently pass. JSON page records are the input boundary; actual PDF ingest, PPTX round trip, and rendered layout review remain outside this exercise.

```json
{
  "revision": "paper-r2",
  "pages": [1, 2, 3],
  "claims": [
    {"id":"C1","page":1,"locator":"Scope paragraph 1","text":"The mock run uses index cards.","status":"reviewed","interval":null,"unit":null},
    {"id":"C2","page":2,"locator":"Table 1 row A","text":"Median sorting time: 12","status":"reviewed","interval":"10 to 14","unit":"seconds"},
    {"id":"C3","page":3,"locator":"Limitations paragraph 1","text":"The mock run excludes waiting time.","status":"reviewed","interval":null,"unit":null},
    {"id":"C4","page":3,"locator":"Discussion paragraph 2","text":"All future sorting runs are faster.","status":"unreviewed","interval":null,"unit":null}
  ],
  "captions": [
    {"id":"K1","page":2,"figure":"F1","text":"Card positions in the mock run."},
    {"id":"K2","page":3,"figure":"F2","text":"Unused reserve slot."}
  ],
  "figures": [
    {"id":"F1","revision":"r2","caption":"K1","assetText":"Slots: A occupied, B occupied."},
    {"id":"F2","revision":"r1","caption":"K2","assetText":"Reserve slot: empty."}
  ],
  "budgetSeconds": 480,
  "slides": [
    {"id":"S01","track":"main","title":"Scope","claim":"C1","seconds":60},
    {"id":"S02","track":"main","title":"Run result","claim":"C2","interval":"10 to 14","unit":"seconds","figure":{"id":"F1","revision":"r2"},"seconds":100},
    {"id":"S03","track":"main","title":"Card placement","claim":"C2","interval":"10 to 14","unit":"seconds","figure":{"id":"F1","revision":"r2"},"seconds":100,"stages":["No cards placed.","Card A placed.","Cards A and B placed."]},
    {"id":"S04","track":"main","title":"Reserve slot","claim":"C3","figure":{"id":"F2","revision":"r1"},"seconds":60},
    {"id":"S05","track":"main","title":"Scope limits","claim":"C3","seconds":90},
    {"id":"S06","track":"main","title":"Recap","claim":"C1","seconds":70},
    {"id":"B01","track":"backup","title":"Limits for Q and A","claim":"C3","seconds":null}
  ]
}
```

<a id="evidence-linked-talk-and-rehearsal-replay"></a>

## Evidence-linked talk and rehearsal checks

Use this follow-on to the owner’s timed defense brief when a talk has multiple exports, a short spoken script needs to preserve a caveat, or a rehearsal needs a passage-specific retest. Freeze the source registers, artifact revisions, and rehearsal observations before comparing them. The shared replay uses fictional archive records only.

### Held deck review

1. Reuse `scripts/check-defense-brief.mjs` for the evidence-linked defense brief and its declared timings. Use the timed Beamer backup exercise for the distinction between the main slot and Q&A. Do not add appendix speech time to the main total.
2. Give `reviewDeck` the ordered `source` manifest and the separately transcribed `exported` manifest. Rows identify a slide by `id`, `revision`, and `locator`; source rows also give `section`, `budgetSeconds`, and an optional `figureId`. Export rows supply `notes` with their own source triple and declared `seconds`, and a `figure` source triple when required. `expectedFigures` supplies the current revision and exact paper page/figure locator. Checking notes independently catches a current slide with stale notes. Checking the figure triple catches a stale figure or a declaration of the wrong crop page; it does not inspect image bytes.
3. Pass the exported PDF's digest as `pdfSha256` and, optionally, a report with `render.pdfSha256` and `render.findings` (`id`, `code`). Findings tied to another digest cannot be carried across. The helper prefixes imported issues with `reported-`. It always returns `held`, even for a manifest with no other issues. It does not read the PDF, confirm the reported issue, infer readability or accessibility, establish authorization, or mutate the submitted records.
4. For actual deck evidence, extract page order from the exact PDF, inspect the same revision at the intended size, and compare the rendered figure, title, caption and units with the source and notes. Keep observations tied to the PDF digest and slide ID. Check the editable source and the PDF separately; never infer one from the other. The toy declaration audit here does not complete any native deck or render requirement. The existing offline footer and clipped-equation proofs below exercise different fixed fixtures, not this deck.

### Short script and storyboard

For `checkScript`, prepare a ledger of audience-specific candidate lines. Each row carries `id`, `revision`, `locator`, `audience`, `measured`, an exact `interval` and `caveat`, and a full proposed `line`. The caller supplies `audience`, `limitSeconds`, `wordsPerMinute`, `safeArea` (a title character-count budget, not visual geometry), and ordered `beats` with `source`, `seconds`, `voice`, and `screen`. Choose an alternate opening, not both, for a single short cut. Longer poster variants can use different evidence beats; each must retain the restriction. This is a check on prewritten variants, not a generator of scientific prose.

The helper returns distinct voice and screen tracks. Voice lines must exactly match a current measured ledger row for the audience and contain the recorded interval and caveat; an unmeasured or rewritten line is withheld. `hold` blocks handoff, even when some valid voice lines are retained for repair. Timing checks look for both planned slot overrun and an estimate from the declared speaking rate. At 45 seconds a declared 58-second cut is held; a timed read-through remains separate. The character budget is a preflight prompt to inspect the real frame, not evidence of clipping. Ledger agreement does not establish scientific support.

### Rehearsal record

Rehearse with the owner’s evidence-linked questions. Give `recordRehearsal` a recorded `opening` (`passage`, `observedSeconds`, `limitSeconds`, `observationRef`), `answers` (`passage`, `quote`, `observedSeconds`, `observationRef`, `feedback`, `finding`) and `inferredInterests` (prompt text). Each passage has its own revision and locator. Copy the opening time from the timer record; do not substitute the planned time. For `finding: "overclaim"`, queue the exact passage revision and quote for retest and keep the corrections ledger separate. The supplied interests are always `speculative`, not evidence of examiner views. The replay checks handling of fictional recorded observations, not performance of a human rehearsal.

### Checkout replay

Run the shared packet acceptance from the checkout root:

```sh
node --test test/research-viva-preparation/evidence-linked-talk-and-rehearsal.test.mjs
```

For the existing offline proofs, use only explicitly selected preinstalled tools and fixed checkout fixtures. Run the sourced-footer proof with `AIO_SOURCED_SLIDE_PDFTOTEXT`, `AIO_SOURCED_SLIDE_PDFTOPPM`, and `AIO_SOURCED_SLIDE_SCRATCH` set to trusted absolute local paths. The Beamer clipped-equation proof uses `AIO_BEAMER_KPSEWHICH`, `AIO_BEAMER_PDFLATEX`, `AIO_BEAMER_BIBTEX`, `AIO_BEAMER_PDFTOTEXT`, and `AIO_BEAMER_PDFTOPPM` for its offline native stages.

```sh
node --test test/research-viva-preparation/assets/sourced-slide-footer-proof.test.mjs
node --test test/beamer-clipped-equation-proof.test.mjs
```

Unselected renderer stages are skipped, not passed. Do not substitute the declared findings in this packet for an observed native render or export, a human review, or approval to deliver.

<a id="native-observed-viva-timing"></a>

## Evidence-linked talk deck review

Run this opt-in acceptance test from a source checkout. It generates editable TeX, renders intentionally defective PDF exports, and opens two script-free local HTML views of a synthetic tray-and-tiles ledger. It does not take a thesis, deck, presentation theme, or rehearsal recording as input.

Set these variables explicitly before running the checkout command:

| Variable | Select |
| --- | --- |
| `AIO_TEST_SCRATCH` | An existing absolute local directory for disposable output |
| `AIO_TEST_PDFLATEX` | A trusted absolute path to preinstalled MiKTeX or TeX Live `pdflatex` with the standard article class and fonts |
| `AIO_TEST_PDFTOTEXT` | A trusted absolute path to preinstalled Poppler `pdftotext` |
| `AIO_TEST_PDFTOPPM` | A trusted absolute path to preinstalled Poppler `pdftoppm` |
| `AIO_TRUSTED_CHROMIUM` | A trusted absolute path to preinstalled headless Chromium or a compatible Chromium browser supporting the private debugging pipe |

```sh
node --test test/research-viva-preparation/native-observed-viva-timing.test.mjs
```

A missing opt-in skips the shared test; it does not count as acceptance. No tool is discovered through `PATH` or installed. TeX shell escape and automatic installation are disabled; the browser uses a fresh offline profile and no injected JavaScript. The test removes only its own scratch subtree.

| Criterion key | Expected assertion |
| --- | --- |
| `c9677d0a2ad4` | The held export is an exact hashed PDF. On S3, the TeX log reports an overfull title, the overflow tail is absent from extracted text, and title ink reaches the raster edge. Its declared notes exceed the slot by 45 seconds. |
| `e84795741cf3` | The planned main route totals 600 seconds and excludes B1/B2. Extracted PDF order swaps S2 and S3 against the editable order, and the deck checker rejects readiness. |
| `4510e3c72128` | Five editable TeX slides retain their order in the PDF. Exactly one result label is stale: S3 reads “One tile” in the export instead of “Two tiles”. |
| `91a29806f064` | Native Tab and Right Arrow advance through three radio stages at 320 × 420. Each active caption fits, and the final caption matches both the static fallback and the extracted PDF caption. |
| `d30a56f7158f` | The short route has a 480-second budget and a declared 540-second script. S3's figure is present in editable source and missing from the export's text and raster; figure-bearing exports are the positive raster controls. |

The shared held case reconciles all six slide IDs and each source revision/locator, exposes stale S3 notes, and stays held after the native clipping observation. Diagnostics bind the editable and compiled TeX, PDF, log, extracted text, result raster, and browser input bytes by SHA-256. Exact bytes and timing declarations are not evidence of live delivery, visual quality, or accessibility. Manual visual review, human rehearsal, assistive technology, user observations, and rights review are not run. The editable slides are TeX, not a separate office-format export.

<a id="native-viva-slide-rendering-and-missing-assets"></a>

## Local viva slide checks

The bundled paper and manifest below are synthetic. The deck is editable HTML or LaTeX. The slide IDs, note revisions, and evidence locators are case-local labels, not citations to a real paper.

### Checkout commands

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

### Expected observations

- `9de4f73b29e1`: five Chromium-laid-out slides show S3 twice, omit S4 and crop the S3 label. The six-slide held variant has the intended route and content revisions, but S3 has a stale note revision and cropped label; review readiness remains blocked.
- `58315773355f`: the editable pack preserves the claim locators and distinct Q&A backups. The good asset decodes in a local preview. Replacing it with a nonexistent local asset yields a failed readiness observation derived from Chromium's image state, even when Chromium exits successfully; no ready preview is promoted.
- `0bf169e30c62`: four main slots total 600 seconds, excluding backups. On result S3, the pdfLaTeX log and Poppler raster locate physical clipping; extracted text lacks the paper's unit and carries the older effect revision. A neighboring control caption fits on the page. Review leaves the input unchanged.
- `4f84b950d3fb`: the editable talk includes speaker notes. In the native PDF, the S3 note lacks its evidence citation and the effect card omits the comparator label. The same S3 caption and effect-revision findings apply; no particular presentation host is needed.

These are expected checks, not a verification record. A diagnostic is not approval. Human sight, projected readability, real rehearsal duration, assistive-technology use, Office import/export parity and a human evidence review remain open. If native prerequisites or observations are unavailable, those observations remain open as well.

### Bundled paper and manifest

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

<a id="sourced-slide-footer-proof"></a>

## Six sourced slides: figure and footer proof

This is a synthetic archive example, not research evidence or a finished defense. The source register below is frozen for the exercise. The register has six current evidence rows and one superseded row kept solely to diagnose stale notes. Each slide must match the current source by row ID, revision, and locator; a nearby row or older revision is not interchangeable.

```json
{
  "current": [
    {"id":"S01","revision":"R2","locator":"Scope A1","text":"The mock archive has one shelf."},
    {"id":"S02","revision":"R2","locator":"Method A2","text":"The mock run uses six cards."},
    {"id":"S03","revision":"R2","locator":"Figure A3","text":"The placement marker contains no results."},
    {"id":"S04","revision":"R2","locator":"Checks A4","text":"The footer identifies the current source."},
    {"id":"S05","revision":"R2","locator":"Limits A5","text":"The run does not model waiting time."},
    {"id":"S06","revision":"R2","locator":"Next A6","text":"A second shelf remains outside this run."}
  ],
  "superseded": {"id":"S05","revision":"R1","locator":"Limits A5","text":"Waiting time remains to be inspected."}
}
```

### Review the exact deck revision

1. Reconcile the six ordered PDF pages against the register and check the slide IDs, source revisions, locators and checked text. Compare the placed figure bytes on `S03` with the approved revision. In the held deck, the old left-hand marker (`FIG-A3 R1`) is drawn instead of the approved right-hand marker (`FIG-A3 R2`). The figure is a placement control, not a chart.
2. Independently check the notes packet against the current source rows. The held notes for `S05` remain tied to `Limits A5` at `R1`. Current slide text does not make its notes current.
3. Rasterize the exact PDF at a known scale and inspect the footer on `S04`. The held deck moves that footer toward the right edge, leaving part of its glyphs outside the page. Compare the visible red footer ink against the clean control at the same scale. Text extraction is useful for the source census but is not proof that a footer is fully visible.
4. Hold readiness for the stale figure, stale note, or clipped footer independently. Missing raster evidence is also a hold. A clean receipt from another PDF or notes packet cannot clear the held revision. The clean control demonstrates only the scope of this synthetic check; it is not release approval.

The local proof uses fixed first-party PDF fixtures and two explicitly selected, preinstalled Poppler executables (`AIO_SOURCED_SLIDE_PDFTOTEXT` and `AIO_SOURCED_SLIDE_PDFTOPPM`, absolute local paths). Use an absolute local disposable scratch parent via `AIO_SOURCED_SLIDE_SCRATCH` and run offline. If the proof inputs are not selected, the renderer-dependent check is skipped, not passed. No other pages, arbitrary documents, or external sources are verified here.

<a id="timed-beamer-backup-evidence"></a>

## Seven-minute Beamer defense example

This is a self-contained synthetic thesis excerpt and editable talk plan, not a real study or a finished defense. The example asks whether shelving order changes retrieval time in a simulated archive. It does not establish an effect in a real archive.

### Frozen thesis excerpt

The first JSON block is the thesis excerpt for this exercise. Its SHA-256 covers the UTF-8 text inside the fence, without the delimiting newlines and with CRLF normalized to LF. An anchor identifies a section, table and row; the locator is not a topic name or a link to the whole thesis.

```json
{
  "revision": "archive-simulation-v1",
  "rows": [
    {"anchor":"Section 3.1 / Table 1 / row A","finding":"Across 40 simulated requests, median retrieval was 31 s in shelf order and 38 s in arrival order."},
    {"anchor":"Section 3.2 / Table 2 / row B","finding":"In the 12-request dense-shelf subset, both orders had a median retrieval time of 44 s."},
    {"anchor":"Section 2.2 / Table 3 / row C","finding":"The simulation used one fixed shelf layout and did not model staffing or queues."}
  ]
}
```

### Editable frame plan

Edit speaker cues and the time allocation below, keeping the main route at 420 seconds. A result must select its exact frozen thesis row; the displayed result is taken from that row, not retyped into the plan. `seconds: null` means Q&A only, not a zero-second main frame. The scheduled talk ends on `M5`. Open a `B` frame only in response to a question. The example uses editable text only: an external asset reference, even one that looks local, blocks source generation rather than being ignored.

```json
{
  "thesisSha256": "ae03f66511018861268fef045b799ad75a2ecb33d4ade7ce53548eab3adac42e",
  "frames": [
    {"id":"M1","track":"main","kind":"orientation","seconds":45,"title":"Question and scope","body":"Does shelf order change retrieval time in a simulated archive?","cue":"Define the task and state that this is a simulation."},
    {"id":"M2","track":"main","kind":"orientation","seconds":80,"title":"Comparison design","body":"Compare shelf order with arrival order using the same request sequence.","cue":"Explain the comparison and distinguish the full run from its subset."},
    {"id":"M3","track":"main","kind":"result","seconds":95,"title":"Full-run median","anchor":"Section 3.1 / Table 1 / row A","cue":"Read the two medians and name the population before interpreting the contrast."},
    {"id":"M4","track":"main","kind":"result","seconds":100,"title":"Dense-shelf subset","anchor":"Section 3.2 / Table 2 / row B","cue":"Explain that equal medians do not establish equivalence."},
    {"id":"M5","track":"main","kind":"orientation","seconds":100,"title":"Conclusion and next check","body":"Test the approach under varied layouts before considering a real deployment.","cue":"Recap the scope, propose the follow-up and stop at this frame."},
    {"id":"B1","track":"backup","kind":"result","seconds":null,"title":"What did the simulator omit?","anchor":"Section 2.2 / Table 3 / row C","cue":"Use for questions about transfer to a staffed archive."},
    {"id":"B2","track":"backup","kind":"result","seconds":null,"title":"Which requests were in the subset?","anchor":"Section 3.2 / Table 2 / row B","cue":"Use for questions about the subset denominator and its medians."}
  ]
}
```

Main checkpoints: `00:45`, `02:05`, `03:40`, `05:20`, `07:00`. Both backup frames are beyond the main route and excluded from frame numbering. These are allocated times, not measured rehearsal times.

### Local proof

From the repository root, run `node --test test/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.test.mjs`. The checker at `skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs` emits the editable `.tex` to stdout; it does not compile or save a preview. Run it with Node and redirect stdout to a UTF-8 file in an authorized local workspace (on Windows use a shell with UTF-8 redirection).

The focused test can build a transient PDF preview of this exact fixture. Opt in using both `TIMED_BEAMER_PDFLATEX` (preinstalled MiKTeX `pdflatex`) and `TIMED_BEAMER_PDFTOTEXT` (preinstalled Poppler `pdftotext`), with absolute paths to local executables. With neither selected the test reports the preview as skipped, not verified. The test disables package installation and shell escape, uses a new worktree-local build directory and removes its output. It checks PDF page order, result locators, timing and appendix labels in extracted text, not visual fidelity. No source or preview is uploaded. Read the rendered deck at presentation size and rehearse against the clock before using the plan for a defense.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Offline viva slide pack](#editable-viva-pack-and-stage-reconciliation)
- [Evidence-linked talk and rehearsal checks](#evidence-linked-talk-and-rehearsal-replay)
- [Local viva slide checks](#native-viva-slide-rendering-and-missing-assets)
- [Evidence-linked talk deck review](#native-observed-viva-timing)
