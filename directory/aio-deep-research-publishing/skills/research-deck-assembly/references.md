# research-deck-assembly references

Worked examples and method guides for the research-deck-assembly skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="deck-notes-revision-proof"></a>

## Replay timed notes after a figure revision

Keep the reviewed outline, notes, evidence, and figure from the earlier build. Make a new build rather than replacing that packet. A figure change can make a note stale even when the measured result is unchanged.

1. Tie each result slide to its claim ID, held evidence digest, source revision, and locator. In the synthetic replay, the held value is at `/meanDifference`: across three pairs, the difference was 1 unit on average. The lay wording is reviewed and pinned anew; it is not edited over the previously reviewed result text.
2. Before building, compare the actual figure bytes and draft notes bytes to the pins recorded when that note was reviewed. If the figure differs, hold the note; if the note differs, review it rather than reusing the old decision. The checkout replay does this as a preflight and creates no output for a held note. `deck.mjs` itself does not enforce a note-to-figure pin. Recheck the new figure, refresh the note, build to a fresh directory, and verify that the editable outline, build receipt, and rendered image agree on the exact revised PNG.
3. Rehearse in slide order and record time by slide ID, not position alone. The three-slide fixture declares 12, 25, and 8 seconds against a 45-second budget. The result note repeats the checked wording, and the timed brief points to the exact held evidence. These are planned durations, not measured delivery times.
4. On an image-only result, do not write a numerically specific note while the visual finding is unknown, conflicting, or stale. Inspect the current render yourself and record the number and exact deck digest. The separate two-slide fixture uses a path-drawn value, not selectable digits. A corrected layout and a fresh matching declaration still do not substitute for inspecting the rendered revision. The replay uses stipulated OCR strings; it does not run OCR.
5. Inspect the notes-free viewing file and the intentionally clipped draft separately. In the supported screen render, the clipped draft truncates the legend and its declaration also records a numeric conflict. The unmodified public HTML from the refreshed build displays the full caption and revised marker. The fictional rehearsal marker remains in the private notes and is absent from the public HTML bytes and rendered slide text. Keep the private directory local. The public file is a notes-free projection, not evidence of stripping notes from an arbitrary presentation file.

### Run from a checkout

```sh
node --test test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

To opt into the visual test, set `DECK_NOTES_PROOF_CHROMIUM` to the absolute path of a trusted, preinstalled local Chrome or Chromium executable. The test uses a fresh profile, a debugging pipe, and offline page loading; it does not download a renderer. No renderer means an explicit visual skip, not a pass. Setting `DECK_NOTES_PROOF_TMPDIR` to an existing scratch directory preserves synthetic PNG screenshots there for independent visual inspection. Inspect the image-only result and the legend at the reported viewport; review the entire notes-free derivative as well.

In the checkout run with Chrome 158 at a 1024 × 1320 viewport and scale 1, the [seed](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/seed.html) and [corrected](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/corrected.html) both visibly read `42`. The seed cuts off `Sample group`; the corrected view shows the full label. The refreshed public deck shows all three slides and the revised figure. This is a screen-render observation, not an OCR result.

This replay covers editable outline JSON and rendered standalone HTML. It does not verify native presentation files, other renderers or viewport sizes, print/PDF output, audience comprehension, or release readiness.

<a id="deck-overflow-and-timing-retest"></a>

## Retest talk timing and equation overflow

Keep the reviewed source unchanged. Identify the slide by ID and source location, not just by PDF page number. Rebuild a separate revision after editing and check the same slide again. These are two separate synthetic cases; neither is a general-purpose deck or TeX checker.

### Six-minute notes in a four-minute slot

- Review the pinned editable plan and sum the notes in slide order. The draft budgets 75 seconds for `setup` and 285 for `synthesis`: 360 seconds in a 240-second slot. Report both the 120-second overrun and the overlong `synthesis` body (11 lines against the fixture's five-line threshold).
- Shorten the synthesis to the result and its limit, and cut its notes to 165 seconds. The revised plan totals 240 seconds. In fresh PDFs for both source revisions, compare the rendered text with the corresponding editable outline: page 2 keeps its assertion title and goes from 11 body lines to 2. An old source pin does not validate the revision. These are planned durations, not a timed rehearsal.

### Assertion title and overflowing equation

- Compile the exact editable source. Retain the real warning from the compiler log, including its line range. This run reported `Overfull \hbox (673.2425pt too wide) in paragraph at lines 20--20`. The log brackets the warning inside `equation`, and reopening the pinned source puts the equation on line 20, under the assertion title “Each term contributes to the total”. The same title identifies page 2 of the rendered deck.
- Check the actual frame as well as the log. At 72 dpi on the 400 × 225 raster, the fraction bar had 348 consecutive dark pixels ending at the physical right edge (x=399). That measured clipping is separate from the warning, which reports excess beyond the text area.
- Rewrite the expanded numerator as the equivalent indexed sum. Recompile, reopen the corrected source, and inspect page 2 again. The overfull warning cleared; the rightmost equation ink was at x=85, with zero dark pixels at the right edge. The test emits the warning, geometry, and source, PDF, log and raster digests for each run. The measurements above are from MiKTeX-pdfTeX 4.27 and Poppler 24.04.0; the test asserts the clipping and correction rather than exact compiler-specific values.

### Shared visual and notes proof

For both cases, reuse the separate offline HTML proof. `deck-visual-evidence.test.mjs` independently checks that a pinned review flags the clipped legend and conflicting recorded number, rejects stale findings, and that the public derivative lacks the seeded note found in the private copy. The companion `deck-notes-revision-proof.test.mjs` can additionally measure the clipped legend in a browser and check the rendered notes-free derivative. Its asset records an earlier screen observation; the browser check was not rerun for this PDF proof. No test runs OCR. The derivative is a known notes-free projection, not a sanitizer for arbitrary presentation files.

### Run from a checkout

Set `AIO_TEST_SCRATCH` to an existing absolute scratch directory and `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFTOPPM` to absolute paths to trusted, preinstalled binaries. pdfLaTeX needs the local standard `article` class and fonts. The test accepts only its fixed, hash-pinned synthetic TeX, disables shell escape and automatic installs or generation, and removes the temporary build directories. Missing tools skip the corresponding render test, not the source checks.

```sh
node --test test/research-deck-assembly/deck-overflow-and-timing-retest.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

The shared browser check requires a separate opt-in: set `DECK_NOTES_PROOF_CHROMIUM` to an absolute path to trusted, preinstalled Chrome or Chromium. It uses a disposable profile and offline page loading; without the setting no new browser result is inferred.

<a id="deck-scene-and-coverage-handoff"></a>

## Hand off a timed storyboard and deck coverage

Keep the reviewed source packet, the storyboard, the exact viewing copy, and the private notes separate. Freeze their SHA-256 pins before review. Identify findings by stable scene or slide ID (or by the exact metadata field), and include the digest of the artifact inspected. A build receipt confirms bytes, not the checks that require a person. Do not carry an old finding forward after the bytes change without checking the new copy.

### Four independent original checks

1. **Storyboard.** Give each scene an inclusive start and exclusive end time, planned narration, and the on-screen figure or label. Give the spoken and displayed assertions their own source references: revision, exact locator, and digest. Resolve both references and compare the assertions, not just their citations. In the 90-second fixture, `setup` (0:00–0:20) shows and says six samples; `method` (0:20–0:55) shows two rounds but says four; `result` (0:55–1:30) shows and says three pairs. Hold `method` and retain the two-round source. This is a storyboard check, not a recorded rehearsal or a media export.
2. **Figure tasks.** List each figure's current source pin, prep owner, prerequisite, and independent review owner. In the example, at most two local preparers can work independently, and one reviewer checks each panel after its preparation. The `setup` panel has a recorded check for the exact copy; the `result` copy still shows the previous panel and its reviewer is currently unavailable. A solo preparer may inventory the copy and mark holds, but cannot substitute for independent review. Record `result` as **unverified**, for both the stale figure source and the unavailable reviewer. The plan does not assign workers or execute dependencies.
3. **Coverage.** Inventory hidden slides as well as visible slides and check notes by slide ID. Record `backup` as hidden, `core` as having an empty note, and `core/demo` playback as **not tested**. The fixture has inert media markup and no playable payload; it is inspected as bytes, never opened in a player or browser. A successful export is not playback evidence.
4. **Caption, notes, and metadata.** Compare both the figure caption and the companion notes to the exact source passage. In the `result` fixture the caption stays within one bench run, but the note says the marker always appears. Record that scope error against the pinned notes and its slide in the pinned deck copy. Separately record the synthetic author field in that copy's HTML head. Inspect metadata even when the author is not displayed on a slide. Finding one author field is not an anonymity certification, and checking notes is not a metadata audit.

The checkout tests use only fixed synthetic storyboard, source, and HTML shapes. Their checks do not parse arbitrary decks, interpret unrestricted prose, inspect native containers, or authorize release.

### Independent consolidated check

Use the [declared visual review fixture](assets/visual-evidence/seed-review.json) on its [exact seed HTML](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/seed.html). The seed holds `result` for a clipped legend and a numeric conflict (`42` recorded as OCR versus `24` recorded as reviewed). This replays declared evidence; it does not run OCR. The [corrected fixture](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/corrected.html) has different bytes and needs its own declaration. Separately check the held clipped draft and the notes-free derivative from the [notes revision replay](#deck-notes-revision-proof): the planted private note must be present in the private notes and absent from the public export bytes and rendered slide text. A note-free projection of the bundled fixture is not proof that arbitrary decks were stripped or anonymized.

Run from a checkout root:

```sh
node --test test/research-deck-assembly/deck-scene-and-coverage-handoff.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/deck-notes-revision-proof.test.mjs
```

The existing optional render test requires an explicit `DECK_NOTES_PROOF_CHROMIUM` opt-in to a trusted, preinstalled local executable. It uses an offline disposable profile and renders only the existing synthetic visual-review fixtures. Without opt-in, record the actual render as skipped; the declared checks and byte-level notes check still run. This option does not exercise the media element in the original coverage case.

<a id="deck-staging-and-render-lineage"></a>

## Stage a deck and check its rendered lineage

A staged outline is not an export, and an export that reproduces byte for byte can still clip a title or legend. Review the editable source, the build receipt, and the exact notes-free derivative separately. Keep any defective derivative for comparison, but hold it from handoff.

### Stage without replacing anything

1. Set aside a writable local copy of the reviewed input packet. Record the SHA-256 of the approved outline and inventory the existing deck, including its local receipt and notes. Use the held claim and evidence files already named by the outline. Do not re-pin changed evidence to make it pass.
2. Edit the Markdown in a separate file. Keep stable slide IDs and leave the reviewed result statement unchanged. The adapter returns editable candidate JSON with the original claim and evidence references. Write that JSON with exclusive creation to a **fresh directory**. It is the only output at this stage: do not invoke the deck builder or copy in notes. If staging fails, discard only the failed new stage; never retry over the existing deck.
3. Check the candidate title, order and intended-use revision. Confirm that the result's claim and evidence IDs and the held bytes still resolve to the approved source. Compare the existing deck and input inventory and hashes with the before-state. Have the author approve content changes before building a separate export.

For example, from the bundle root with a trusted local Node executable, the bundled [synthetic edit](#synthetic-editable-outline) can be staged as follows in a POSIX shell. Substitute local paths for `WORKSPACE` and `FRESH_STAGE`; the latter must not exist. Copy `assets/synthetic` into `WORKSPACE` without changing the input bytes.

```sh
candidate=$(node scripts/markdown-outline.mjs "$WORKSPACE" outline.json \
  7b2bb6be7043ea1151d3ad30b459f4fd3edd127e666357c0aa2d21b81a51f2ec \
  editable-outline.md) && mkdir "$FRESH_STAGE" &&
  (set -C; printf '%s\n' "$candidate" > "$FRESH_STAGE/outline.json")
```

### Keep the visual checks separate

| Fixture | What to check | Local observation |
|---|---|---|
| Five-slide talk | Sum the durations, then check rendered order, headings, evidence locator and legend against the editable source. | `intro` 55 s, `method` 75 s, `result` 135 s, `scope` 75 s, `close` 80 s: **420 s planned**, not rehearsed. Slide 3 (`result`) shows `/meanDifference` from `synthetic-ledger-v1` and cuts off `Sample group`. |
| Fixed HTML layout | Compare a clean and a defective derivative with the same pinned, first-party CSS. Check slide positions and box sizes; inspect the title and placeholder separately. | Slide 1 (`intro`) cuts off the deliberately long heading and shows `Replace this template copy`. The slide boxes match the clean variant and the approved CSS and outline remain unchanged. |
| Schematic and result | Check held schematic and reviewed PNG bytes independently of the numerical evidence. Compare the exact derivatives rather than relying on unchanged alt text or captions. | The arrow in `method` is shorter in the altered SVG. Its digest no longer matches the held SVG, even though the result statement and reviewed result PNG are unchanged. A separate byte-level mutant changes the PNG and is flagged on `result`. |
| Notes-free derivative and disputed reading | Tie the declaration to the exact HTML SHA-256 and use the slide inventory from the build receipt. Check the private note is present in the local notes output but absent from public bytes and rendered text. | The five-slide HTML holds `result` for `legend-clipped` and `numeric-conflict`: the stipulated OCR record says `7`, while the held source and visible result say `1`. The other slides do not hold. No OCR was run. |

For a minimal standalone replay, inspect the bundled [seed](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/seed.html) and [correction](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/corrected.html) in a trusted preinstalled browser using a disposable profile, offline, using only the local synthetic files. Then run the two `visual-evidence.mjs` replay commands in the [skill guide](SKILL.md#inspect-the-synthetic-case-independently). The seed shows `42` and truncates the legend, the correction shows `42` and the full label. The seed's **recorded** `42` versus `24` is a conflict; applying that declaration to the correction is stale, not a new review. For a real print deliverable, follow [the separate print-parity check](#deck-timing-and-export-parity) on the actual export.

#### One local screen-render record

Chrome `158.0.8127.88`, 1024 × 2250 CSS pixels, scale 1. The staged source used for the main derivatives was `e67722be266a3df34967172c7c92c414e31a8ca2d21e7f3d6b2f0c1826cd6f4f`. The numerical claim points to `paired-result` at `/meanDifference`; the held result file is `2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e`. The separate five-slide review record was `365d10ccf50c770647e9127cfcedf0aa9332c6e110e727e3603e097afe9aa6d6`.

| Inspected derivative | HTML SHA-256 | Screenshot SHA-256 |
|---|---|---|
| Five-slide clipped legend | `f8a33faad8bb25d1bdfd821645bcce920e59d6b827220c09e6bef62b17b650f9` | `ad8df310b4c73edf35566d59da2d68f06fba288eee5e28da9d0fd555bbf9bae8` |
| Fixed layout, clean | `262eabc1cd2b8aa4dfceb9e1e68bb4158fb1921835c4e181094b402c6aa08490` | `a6a10cf8fabbc0fcf41dbffe08ee712ef06578e60cfde43ef832469c3d8e8f59` |
| Fixed layout, defective | `574b1d8dc9d4522b1686abe25be280719c001e5126d4c315edc331103aa822cb` | `2cfc23fe90f2cf3dbed3934d467845f7ce6fd2e03328e4d3cef6c69212eb7083` |
| Schematic matches held source | `f91e9cc8911f380cb888593703b34160297e194d20ee32393fd1e2c79f627ddd` | `d44704f10c99b005b7e5f9aadfba2d8a53849355987f79730a9e1c658dd1fd06` |
| Altered schematic | `e47889c51bd5c3f6c7e21adcbba86a289df596758c642a6f902843857183ee93` | `693752cfa3cc1d83a85cf89e6c13479a611e4de0f209d08d9698877425654c85` |

These hashes identify this run, not a portability requirement for screenshot bytes. The layout, clipping injection and SVG insertion are synthetic fixture operations performed after the ordinary HTML build; the bundle does not import templates, edit native presentation files, or automatically validate arbitrary SVG derivatives. This check is not a measured rehearsal, live OCR, a print check of these variants, accessibility certification, or release approval.

<a id="deck-timing-and-export-parity"></a>

## Check deck timing and PDF parity

Hold a deck if the talk exceeds its slot or if a slide is dense, missing, or changed in the exported PDF. These are separate checks: a matching page count does not prove matching content, and a matching PDF does not prove that the talk fits the slot.

1. **Freeze the editable source.** Record the source SHA-256, ordered slide IDs, expected title and essential text per slide, and the planned time for each slide. Keep presenter notes out of the public source. Budget transitions and pauses explicitly if they count toward the slot.
2. **Check the budget.** Sum the planned durations and report the difference from the target. After cutting, recompute against the revised source pin. Planned timings are not a timed rehearsal.
3. **Inspect the exact export.** Record the PDF SHA-256, renderer/version, and inspection size. Count pages from the actual PDF, then compare each page with its expected slide in order. Check headings, statements, and figure or table labels where relevant. For a real deck, inspect the rendered pages as well as extracted text: extracted words can survive even when the corresponding mark is clipped or obscured.
4. **Try one concrete audience task.** For example, ask “What should we try next, and on which slide?” Look for the answer on the rendered slide, not in the notes or outline. Record the slide and answer, the size used for inspection, and any ambiguity. Recheck after the cut or export changes; do not carry a result over to changed bytes.

### Synthetic checkout replay

The editable source is a three-slide, plain-language outline (`setup`, `result`, `next`), rendered to PDF through local pdfLaTeX. It describes a paper guide tried on two empty boxes; it is not a report of a real experiment. The replay separates three cases:

| Case | Timing plan | PDF check |
|---|---|---|
| Dense draft | 80 + 230 + 170 = 480 s, 120 s over a 360 s slot | All three pages are present; the result has 14 body lines and small body text. |
| Missing export | Same pinned 480 s plan | There are two pages for three slides; `next` is absent. |
| Shortened revision | 80 + 175 + 105 = 360 s | All three pages match the revised source in order. On page 3 the next check is to try the guide on a full box. |

The fixture checks no more than five body lines per page, body-word bounding boxes at least 16 PDF points high, words inside the chosen margins, and visible ink inside each word's box on a 720 × 405 raster at 72 dpi. These are fixture thresholds, not universal typography rules. The revised result also keeps the scope limit visible: only empty boxes have been tried. The PDF is a bounded text-only case; no chart is needed. For the separate clipped-legend and conflicting OCR-record example, follow the existing synthetic visual-evidence replay in the skill. That gate checks declarations, not live OCR. It also has a checkout case that keeps the seeded marker in private notes and excludes it from the notes-free HTML handoff.

From a source checkout, set `AIO_TEST_PDFLATEX`, `AIO_TEST_PDFINFO`, `AIO_TEST_PDFTOTEXT`, and `AIO_TEST_PDFTOPPM` to absolute paths to trusted preinstalled executables. The test uses MiKTeX with installation and shell escape disabled, or TeX Live with shell escape and automatic TeX/font generation disabled. If tools are not selected, the render case is explicitly skipped; timing arithmetic and comparison-logic tests do not replace it.

```sh
node --test test/research-deck-assembly/deck-timing-and-export-parity.test.mjs test/research-deck-assembly/deck-visual-evidence.test.mjs
```

The diagnostics print SHA-256 digests of the outline, editable TeX, and PDF for each build. Set `AIO_TEST_SCRATCH` to an existing local scratch directory and `AIO_TEST_DECK_KEEP=1` to retain the run directory for visual inspection. In the MiKTeX 26.5 NEXT / Poppler 24.04.0 local replay, the revised outline was `1ef134fdc86db9772fbac6405301c0dbb6c61a885f048961afb101002a43c7b6` and its PDF was `0483249b392523036a4be8b5d039626457017d864e4c6933e0bd22deba312072`; a different toolchain may produce different PDF bytes. Bind your observations to the artifact you actually inspect.

This is one layout and answer-finding check. It is not a reader study, measured delivery, a screen-reader or tagged-PDF test, an accessibility certification, or permission to release the deck.

<a id="evidence-linked-talk-decisions"></a>

## Evidence-linked talk decisions

Four local rehearsal examples using **fictional records only**. These are editable talk plans, not generated presentation files or scientific reviews. A locator such as `readout-v1#/reading` names a record revision and the exact passage in that record. Resolve it against that case's exact record revision; a matching field name in a different record is not a substitute. Record the packet digest and freeze it before making rehearsal changes. A changed record, result, qualifier or note needs a new check, not a refreshed pin used to bypass the old one.

Read `main` in order. Each slide has an assertion title and the locator(s) for the on-slide text. Read its private cue in `notes` by `slideId`, not by position. Each cue lists the passage(s) to use aloud. Backups answer one question each; don't budget them in the main run. A cut-list entry names an item to remove and why; never use it to remove a qualifier that changes the claim. Timings here are planned speech, not measured delivery.

### Measurement decision for a mixed project team

Teach the unit before giving the reading. The group needs to choose whether to repeat or proceed, not to learn instrument terminology. Put the threshold alongside the reading so the audience can question the recommendation. On the final slide, show the question, both options and the recommendation together.

```json
{
  "id": "measurement",
  "audience": "Mixed project team; no instrument background assumed",
  "records": {
    "readout-v1": { "unit": "Offset is the gap from the target mark, in millimetres.", "reading": "The first reading was 4 mm from the target mark." },
    "repeat-rule-v2": { "threshold": "Repeat a first reading above 3 mm before using it.", "options": "Repeat once now, or proceed with the first reading." }
  },
  "main": [
    { "id": "unit", "title": "A gap tells us how far we missed", "show": ["readout-v1#/unit"] },
    { "id": "reading", "title": "The first reading triggers a repeat", "show": ["readout-v1#/reading", "repeat-rule-v2#/threshold"] },
    { "id": "choice", "title": "Should we repeat before proceeding?", "show": ["repeat-rule-v2#/options"], "recommendation": "Repeat once now: 4 mm exceeds the 3 mm repeat threshold." }
  ],
  "notes": [
    { "slideId": "unit", "cue": "Point to the target mark before naming the unit.", "refs": ["readout-v1#/unit"] },
    { "slideId": "reading", "cue": "Compare the reading and threshold in the same unit.", "refs": ["readout-v1#/reading", "repeat-rule-v2#/threshold"] },
    { "slideId": "choice", "cue": "Read both options, recommend the repeat, then pause for a decision.", "refs": ["repeat-rule-v2#/options", "readout-v1#/reading", "repeat-rule-v2#/threshold"] }
  ]
}
```

### Six-minute paper talk for methods peers

The two checks test different analysis choices. Keep both in the main sequence, with detail available if asked. The fixture stipulates differences, not precision or statistical significance.

```json
{
  "id": "paper",
  "audience": "Methods peers who know paired task comparisons",
  "budget": 360,
  "records": {
    "task-summary-v1": { "setup": "Compare card sorting with and without a divider.", "primary": "The divider run took 8 seconds less on average.", "boundary": "These were bench tasks, not field trials." },
    "task-checks-v1": { "first": "After excluding practice rounds, the difference was 6 seconds less.", "second": "Using medians instead of means, the difference was 5 seconds less." }
  },
  "main": [
    { "id": "setup", "title": "A divider may help with sorting", "show": ["task-summary-v1#/setup"], "seconds": 50 },
    { "id": "primary", "title": "Sorting took less time with the divider", "show": ["task-summary-v1#/primary"], "seconds": 130 },
    { "id": "practice", "title": "The direction held without practice rounds", "show": ["task-checks-v1#/first"], "seconds": 65 },
    { "id": "median", "title": "The direction held with medians", "show": ["task-checks-v1#/second"], "seconds": 65 },
    { "id": "boundary", "title": "The comparison stops at the bench", "show": ["task-summary-v1#/boundary"], "seconds": 50 }
  ],
  "notes": [
    { "slideId": "setup", "cue": "Define the comparison before discussing time.", "refs": ["task-summary-v1#/setup"] },
    { "slideId": "primary", "cue": "Say the magnitude and direction once.", "refs": ["task-summary-v1#/primary"] },
    { "slideId": "practice", "cue": "Name the exclusion before giving the estimate.", "refs": ["task-checks-v1#/first"] },
    { "slideId": "median", "cue": "Distinguish a change of summary from a change of sample.", "refs": ["task-checks-v1#/second"] },
    { "slideId": "boundary", "cue": "Close on scope, not a field recommendation.", "refs": ["task-summary-v1#/boundary"] }
  ],
  "backup": [
    { "id": "practice-q", "title": "Practice-round exclusion", "question": "What happens without practice rounds?", "refs": ["task-checks-v1#/first"] },
    { "id": "median-q", "title": "Mean versus median", "question": "Does the choice of summary change the direction?", "refs": ["task-summary-v1#/primary", "task-checks-v1#/second"] }
  ],
  "cuts": [
    { "slideId": "setup", "remove": "Second verbal walkthrough of the sorting task", "reason": "The setup slide already states the comparison." },
    { "slideId": "median", "remove": "Verbal refresher on computing a median", "reason": "Methods peers know the term; keep the result and the scope boundary." }
  ]
}
```

### Milestone decision for a resource owner

Put the plan and the deviation in separate statements. Ask for approval, not for an acknowledgement of status. The proposed move is not an approval or a prediction that the move will fix the gap.

```json
{
  "id": "resources",
  "audience": "Project lead who owns analyst allocation",
  "records": {
    "plan-v3": { "milestone": "Validate 20 labels by day 5." },
    "run-log-v4": { "observed": "At day 5, 14 labels passed validation.", "deviation": "Six labels remain in the manual-check queue." },
    "allocation-v1": { "request": "Move two analyst hours from template cleanup to the manual checks tomorrow.", "tradeoff": "Template cleanup would move to the following day.", "review": "At tomorrow's check-in, report how many of the six cleared validation." }
  },
  "main": [
    { "id": "plan", "title": "Validation was due on day five", "show": ["plan-v3#/milestone"] },
    { "id": "deviation", "title": "Validation is behind the plan", "show": ["run-log-v4#/observed", "run-log-v4#/deviation"] },
    { "id": "allocate", "title": "Can the project lead approve the two-hour move today?", "show": ["allocation-v1#/request", "allocation-v1#/tradeoff", "allocation-v1#/review"] }
  ],
  "notes": [
    { "slideId": "plan", "cue": "State the planned count and day before giving status.", "refs": ["plan-v3#/milestone"] },
    { "slideId": "deviation", "cue": "Reconcile the passed and queued counts against the plan.", "refs": ["plan-v3#/milestone", "run-log-v4#/observed", "run-log-v4#/deviation"] },
    { "slideId": "allocate", "cue": "Ask for approve or defer today; restate the consequence and follow-up.", "refs": ["allocation-v1#/request", "allocation-v1#/tradeoff", "allocation-v1#/review"] }
  ]
}
```

### Seven-minute conference talk for a broad research audience

Keep the qualifier both on slide and in speech. The draft budgets 7:20, so flag the overrun before rehearsal and trim 20 seconds from setup. Never move the limitation to backup to make the slot.

```json
{
  "id": "conference",
  "audience": "Conference attendees from other methods areas",
  "budget": 420,
  "records": {
    "guide-abstract-v2": { "setup": "We compared finds with and without a printed guide.", "result": "With the guide, participants found two more cards on average.", "qualifier": "The small pilot leaves the size of the improvement uncertain." },
    "guide-methods-v1": { "sampling": "The pilot used volunteers from one lab; no second site was tested." }
  },
  "main": [
    { "id": "setup", "title": "Can a printed guide help people find cards?", "show": ["guide-abstract-v2#/setup"], "seconds": 110 },
    { "id": "result", "title": "The guide helped in this pilot", "show": ["guide-abstract-v2#/result", "guide-abstract-v2#/qualifier"], "seconds": 245 },
    { "id": "close", "title": "The size of the gain is still uncertain", "show": ["guide-abstract-v2#/qualifier"], "seconds": 85 }
  ],
  "notes": [
    { "slideId": "setup", "cue": "Explain the comparison without task-specific jargon.", "refs": ["guide-abstract-v2#/setup"] },
    { "slideId": "result", "cue": "Read the result and the uncertainty together.", "refs": ["guide-abstract-v2#/result", "guide-abstract-v2#/qualifier"] },
    { "slideId": "close", "cue": "Leave the audience with the limitation, not a promise of replication.", "refs": ["guide-abstract-v2#/qualifier"] }
  ],
  "backup": [
    { "id": "sampling-q", "title": "Where the pilot ran", "question": "Was the guide tried at another site?", "refs": ["guide-methods-v1#/sampling"] }
  ],
  "cuts": [
    { "slideId": "setup", "remove": "Repeated setup example", "seconds": 20, "reason": "Keep the comparison and all uncertainty wording." }
  ]
}
```

### Separate visual gate

Follow the bundled [offline visual-check procedure](SKILL.md#check-declared-visual-findings-optional). Review the clipped legend on the actual render, then replay the pinned conflict declaration for the same slide and bytes. The supplied OCR strings are synthetic declarations, not newly measured or independently verified OCR. Check a notes-free export independently of the held draft: the seeded private note should be present in the private file and absent from both the public bytes and the rendered deck. Do not clear the held draft just because notes are absent. Use only original synthetic pages in an offline, disposable browser profile; if no trusted local renderer is selected, record the render as not tested.

<a id="held-research-talk"></a>

## Check an evidence-linked research talk

Use this check for a bounded local exercise: turn a short fictional paper into an editable three-slide outline (orientation, result, takeaway), a standalone HTML deck, and separate private speaker notes. The result uses a shorter statement than the source passage while retaining its scope. A note can drift even when the slide and figure are unchanged.

### Replay the example

From the repository root:

```sh
node --test test/research-deck-assembly/held-research-talk.test.mjs
```

The test builds and verifies the kit in a fresh temporary directory with the existing deck command. It pins the paper's exact result passage and PNG before building. Both the shortened claim and the embedded PNG locate to `s-result` in the generated HTML. The private notes are keyed to the same slide order, with 12, 25, and 8 planned seconds against a 45-second budget. A second build changes only the result note to overstate the finding. The HTML bytes and figure lineage stay unchanged; the checker reports `note-drift` for `result` / `s-result`. Keep the original note pin when running this check; replacing it with the new draft's digest would hide the change.

### Check the same artifacts in a local script

First run `deck.mjs verify WORKSPACE OUTLINE NOTES OUTPUT-DIRECTORY` with local basenames for the last three arguments. Then import `checkHeldResearchTalk` from `scripts/check-held-research-talk.mjs` under the skill and pass an object of byte buffers from that same kit:

- `paper`: JSON with `revision`, one `results` row with `passage`, and one `figures` row with `id`, `caption`, and `sha256`. `figure` is the exact original PNG bytes.
- `handoff`: JSON with `schemaVersion: 1`, `kind: "synthetic-research-talk-handoff"`, `paperRevision`, and `paperSha256`. Its `claim` records `locator: "/results/0/passage"`, the exact `quote`, and `sha256` of the JSON array `[claimId, useRevision, "measured", shortenedStatement]` serialized with `JSON.stringify`. Its `figure` records `locator: "/figures/0"` and the source PNG's `sha256`. `budgetSeconds` and `notes` declare the planned timing; give each note row its `slideId`, exact UTF-8 text digest as `sha256`, and `speechSeconds`, in slide order. Keep this handoff separate from the draft and reuse its exact bytes when checking for drift.
- `outline` and `notes`: exact editable input bytes. `html`, `privateNotes`, and `receipt`: exact `public/deck.html`, `private/speaker-notes.json`, and `private/build-receipt.json` bytes.

Serialize the paper and handoff with `JSON.stringify(value, null, 2)` followed by a newline in UTF-8. Keep notes, the receipt, and the handoff local. The checker throws on structural or lineage mismatches and returns findings for changed note text or a planned time over budget. A changed note needs review even when the public HTML still passes byte replay.

The example uses synthetic support and rights declarations only. The checker matches exact bytes and IDs; it does not establish that a shortening is scientifically accurate, validate reviewer identity, grant rights, measure delivery time, or inspect a browser, PDF, or native slide render.

<a id="held-walkthrough-timelines"></a>

## Held walkthrough timelines

Use this offline fixture check to revise a walkthrough time budget and decide whether a storyboard handoff should stay blocked. It does not rehearse narration, play or probe clips, compose media, or approve an export.

From the repository root, run `node --test test/research-deck-assembly/held-walkthrough-timelines.test.mjs` to replay the example. All timings are in whole seconds. The two-scene draft budgets 90 seconds; the seeded timeout record declares 110 seconds (20 over). The draft revision allocates 0–25 seconds to setup and 25–90 seconds to the result. The result keeps the exact caveat and its source revision, locator, and digest. These new timecodes are planned, not measured.

### Inputs and results

- Pass records as `{ bytes, sha256 }`: a `Buffer` of compact `JSON.stringify` UTF-8 bytes (up to 16 KiB) and its lowercase SHA-256 digest. Use caller-supplied pins for the intended fixture records. A digest checks byte identity, not the truth or authority of a record.
- Use a `synthetic-storyboard` record with `budget`, one to sixteen ordered `scenes` (`id`, `body`, `seconds`, `clipSha256`), and `requiredCaveat` (`sceneId`, `revision`, `locator`, `sha256`). Set the locator to `/limitation` and put the caveat text on the named scene as `caveat`.
- Each `synthetic-timing-record` includes `storyboardSha256`, `elapsed`, `timedOut`, `exitStatus`, and ordered `scenes` (`id`, `seconds`). Scene durations must sum to the declared elapsed time; the draft durations must sum to the budget.
- Call `reviseTimedStoryboard({ planPin, caveatPin, timeoutPin, revisionPin })` with a caveat record containing `revision` and `limitation`, and a revision containing `draftSha256`, `timeoutSha256` and the ordered revised `scenes` (`id`, `body`, `seconds`, plus `caveat` on the required scene). The check rejects a stale pin, a missing or changed caveat, or a revised plan over budget. Its result separates declared run scene timings from revised plan timings.
- Call `replayStoryboardHandoff({ planPin, baselinePin, replayPin, clipBytes })` with a `Map` from scene ID to inert placeholder `Buffer` (1 byte to 16 KiB per present clip). A changed exit status or timeout flag, missing clip, or clip digest mismatch returns `blocked` with reasons, ordered timecodes for both runs, and their pins. Invalid input records throw. `fixture-checks-clear` means the fixture checks passed; playback is still `not-tested` and media quality and export status are not assessed.

<a id="isolated-slide-replacement-and-committee-brief"></a>

## Check one slide replacement without changing the rest of the deck

Use this check when exactly one figure reuse request is unresolved and the deck owner wants to replace that slide. Hold the target slide and keep the previous deck untouched. This check compares editable source and figure bytes, not screenshots. It does not decide figure rights or approve the export.

1. Freeze the ordered slide IDs and SHA-256 pins from the original deck before editing. For each slide, pin its editable source bytes and its optional figure bytes separately. Keep this manifest independent of the candidate; rebuilding the expected base from the candidate would hide collateral changes.
2. Replace the held slide at its existing ID and position. Keep each unaffected slide's source and figure bytes unchanged. Use a separately reviewed disposition for the replacement figure and intended use; do not carry the old decision to new bytes. A replacement may also omit the figure and remove its corresponding record.
3. Call `checkSlideReplacement` in `scripts/check-isolated-slide-replacement-and-committee-brief.mjs`. Provide `expectedBase` in the shape returned by `snapshotSlides` (`id`, `sourceSha256`, `figureSha256`); use `null` for no figure. `before` and `after` are ordered `{ id, source, figure }` rows with raw Node `Buffer` values (`figure` may be `null`). Provide `slideId`, `useRevision`, `beforeRecords` and `afterRecords`; each figure record has `slideId`, `figureSha256`, `useRevision` and `decision` (`cleared` or `unresolved`). Inputs are bounded to 2–24 slides and 1 MiB per source or figure.
4. A stale base, changed slide inventory or ambiguous record is rejected. `held` reports stale, missing or unresolved figure records, changed bytes on unaffected slides, or a target not actually replaced. `replacement-checks-clear` means the byte and record checks passed only. Before release, separately review the replacement's claims and inspect the exact new render. The check does not derive claims, durations, permissions or visual observations from the records.

### Draft an evidence-linked committee outline

Call `planCommitteeBrief` with the held UTF-8 `sourceBytes`, a `sourceId`, an independently pinned `expectedSourceSha256` and a `proposedOrder` of `{ id, statement, line }` entries in presentation order. A statement must exactly match the indicated one-based source line; use `null` for an unresolved result. The draft retains the order and locators of exact matches and excludes unresolved or mismatched text; the private hold list records their IDs and reasons. An exact match locates wording, not scientific support or approval for sharing. Review the draft and all holds before creating a public outline.

Run the shared offline fixture from the checkout root:

```sh
node --test test/research-deck-assembly/scripts/check-isolated-slide-replacement-and-committee-brief.test.mjs
```

The records are fictional. The fixture exercises a held reuse request, an isolated replacement, and negative controls for edits on other slides and stale decisions. It runs no renderer or external service.

### Reuse existing render and parity checks

- `node --test test/research-deck-assembly/deck-visual-evidence.test.mjs test/research-deck-assembly/scripts/deck.test.mjs` checks the declared clipped-legend and OCR conflict holds, stale review binding and the notes-free HTML boundary. Declaration replays are not observations.
- `node --test test/research-deck-assembly/offline-deck-render-and-editability-replay.test.mjs test/research-deck-assembly/observed-moved-result-deck.test.mjs` contains opt-in local checks for OCR and clipping, exact rendered slide IDs, and the private-note marker boundary. The clipped inspection copy and the shareable derivative are different artifacts; do not treat the inspection copy as a release candidate.
- `node --test test/research-deck-assembly/deck-overflow-and-timing-retest.test.mjs test/research-deck-assembly/deck-timing-and-export-parity.test.mjs test/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.test.mjs` covers existing portions of source-bound timing plans and backup/export parity. The overflow test keeps compiler diagnostics separate from exact-render measurements. It does not join those measurements to an unsupported claim in the same six-minute frame plan.

A skip or a fixture declaration supplies no new native observation. Planned durations are not rehearsed speaking times. This replacement replay does not cover two-build overlap, Chinese glyph inspection after a split, native table or equation editability, or anonymity beyond the seeded marker tested by the existing deck fixtures.

<a id="native-deck-clipping-and-print-parity"></a>

## Native deck clipping check

This opt-in check uses the checkout's synthetic outline, notes, paired result and figure. It writes only synthetic fixtures to fresh disposable scratch. It does not open a deck from the user's files or use a browser session. The outline is a fixture for the approved input, not evidence of live approval.

From the checkout root in PowerShell, substitute trusted preinstalled executable paths and an existing local disposable scratch directory. Use an offline environment; the browser also runs with background networking disabled, blocked name resolution, no external page resources and a fresh private headless profile per invocation. No install, download, server or browser login is needed.

```powershell
$env:AIO_TEST_DECK_LINEAGE_CHROMIUM = 'C:\path\to\installed\chrome.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\path\to\installed\pdftotext.exe'
$env:AIO_TEST_SCRATCH = 'C:\path\to\existing\offline-scratch'
node --test test/research-deck-assembly/native-tail-deck-clipping.test.mjs
```

Missing selections skip the test and leave the native checks open. Invalid or failing selections fail the opted-in test. Arguments are fixed, with no shell; each call has a timeout and an output cap. Scratch is removed on normal test teardown. Test diagnostics carry hashes and measurements, not private-note contents.

| Criterion | Expected assertion when opted in |
| --- | --- |
| `7bce694ed47b` | Render both revisions in Chromium. Reject the earlier screenshot's source digest against the current source and accept the current binding. The prior legend fits; only the current result slide has hidden horizontal legend overflow. |
| `c569d50e6a1d` | Start with the synthetic approved-outline fixture. Check each slide's frame/title bounds and order, preserve its source notes and detect the prototype labeled editable as a loaded image with no editable text/cell. Chromium must perform an actual typed-text insertion into the source body and result cell. |
| `fb1c9a4142a5` | The figure and equation load as images; the source body and result cell are editable in HTML, and the printed equation is labeled raster-only. Page-by-page `pdftotext` output must preserve slide order, body text, numeric table values and private notes in the private rendered copy. |
| All three, consolidated | The native geometry check flags the clipped legend on `result`. Compare the seeded OCR claim `7` with the public PDF's native text-layer value `1`, with an agreeing control. Strip notes before printing; the positive-control private PDF contains the notes, while the public HTML source and public PDF extraction omit them, including the confidential fixture marker. |

**Open / not tested:** live OCR, human sight and visual approval, and actual assistive-technology results. `pdftotext` reads the text layer; it is not OCR and does not prove pixels are legible. Bounds and editable HTML observations do not establish office-format editability, and notes omission from source plus extraction is not a general PDF sanitization claim. This write-up describes assertions, not observed pass results.

<a id="native-observed-deck-notes"></a>

## Check five-minute deck exports and timed notes

This checkout test uses one synthetic deck across two revisions. It compares the actual PDF page order and text with the fixture's approved plan, then checks that the edited HTML, PDF, and private timed notes belong to the same revision. The synthetic plan stands in for an approval; this does not record a real approval.

### Run from a checkout

From the checkout root in PowerShell, substitute trusted, preinstalled executables and an existing local disposable scratch directory. Run offline. The test prints fixed local HTML pages with Chromium, reads the PDFs with `pdftotext`, and removes its scratch subdirectory. It uses a fresh private headless profile for each browser call, no external resources, fixed arguments without a shell, and per-process time and output limits. It does not download or install tools or use an existing browser profile.

```powershell
$env:AIO_TEST_DECK_LINEAGE_CHROMIUM = 'C:\path\to\installed\chrome.exe'
$env:AIO_TEST_PDFTOTEXT = 'C:\path\to\installed\pdftotext.exe'
$env:AIO_TEST_SCRATCH = 'C:\path\to\existing\offline-scratch'
node --test test/research-deck-assembly/scripts/visual-evidence.test.mjs
```

Missing settings skip the entire native test; invalid selections or tool failures fail it. These are expected assertions, not observed results:

| Criterion | Expected assertion |
| --- | --- |
| `e7fa0db77b65` | The prior PDF has three pages for four planned slides; `backup` is missing. The private timing record totals 325 seconds against 300, with all 25 excess seconds on `result`. The timing record must match the plan digest, slide IDs, titles and cues. |
| `c0a07e3a6528` | Chromium sees four editable HTML slides against three pages in the prior PDF. The new PDF matches all four edited slide IDs, headings and body lines in order. A reopened digest manifest pins the updated plan, editable HTML, PDF and private notes and rejects the old PDF. Edited notes total 300 seconds, align with the edited slide text and budget, and reject stale notes even if relabeled with the edited plan's digest. |
| Both, shared | Chromium measures hidden horizontal overflow on the old result legend, but not on the repaired one. The seeded OCR claim `7` conflicts with the PDF text-layer value `1`; `1` is the agreeing control. The existing visual-evidence checker is expected to hold the old result for both reasons. The seeded confidential marker is present in the private PDF extraction but absent from the notes-free HTML and PDF extraction. |

Diagnostics identify the plans, sources, PDFs, extracted text, notes, and updated pair by SHA-256. Planned durations are not a measured rehearsal. The OCR claim is stipulated; neither the extraction nor the declaration checker runs OCR. Chromium layout and text extraction do not replace human visual review, assistive-technology testing, or user testing. This covers editable HTML, not native office-format editability. The notes-free file is a projection of known fixture content, not an arbitrary PDF sanitizer. Rights and release approval remain untested.

<a id="observed-moved-result-deck"></a>

## Check a moved result in the rendered deck

A byte replay can confirm slide order in the kit without showing how the slides appear on screen. Check both the evidence and presenter-note associations by stable slide ID, then inspect the actual notes-free HTML before and after the move.

### Replay the synthetic move

1. Copy the [synthetic workspace](assets/synthetic/outline.json) to an empty local directory. In a fresh copy of the outline named `legend-outline.json`, set `figure.caption` to `Legend: dark teal is the placement marker; light teal is the comparison marker.` Leave all other fields unchanged. For the recorded pins below, write the JSON as UTF-8 using `JSON.stringify(outline)` (no trailing newline).
2. From the skill directory, run these commands with the absolute path to that writable workspace in place of `WORKSPACE`. Stop if any command fails. The bundled [Markdown edit](#synthetic-editable-outline) moves `result` from second to third and edits surrounding text; the result slide itself is unchanged.

   ```sh
   node scripts/deck.mjs build WORKSPACE legend-outline.json notes.json before
   node scripts/markdown-outline.mjs WORKSPACE legend-outline.json 44b8d945a7b1cbf3b63c579806c5d8e8a987e42913fe017d0a637cb18404d90d editable-outline.md > WORKSPACE/candidate.json
   node scripts/deck.mjs build WORKSPACE candidate.json notes.json moved
   node scripts/deck.mjs verify WORKSPACE legend-outline.json notes.json before
   node scripts/deck.mjs verify WORKSPACE candidate.json notes.json moved
   ```

3. Compare the private receipts and notes locally. Both receipts should bind `result` to claim `paired-mean` and evidence `paired-result` at `synthetic-ledger-v1` → `/meanDifference`. Compare the exact evidence SHA-256 and the private-note text by ID, not by array index. `SYNTHETIC-PRIVATE-NOTE-41` should belong only to `result` in each private notes file and be absent from both viewing files. Do not open the private files in the render session.
4. With an explicitly selected, trusted preinstalled Chromium executable, use a fresh local test profile offline. Inspect only `before/public/deck.html` and `moved/public/deck.html`. Confirm the on-screen order by position and slide number, not just the navigation order. The moved result should still display its exact statement, embedded figure, and `Evidence paired-result · /meanDifference`. The repository’s native replay is opt-in via an absolute executable path in `AIO_TEST_MOVED_DECK_CHROMIUM`; a missing setting means rendering was **not tested**.

### Reuse the held visual case

In a separate copy of the moved HTML, replace `figcaption{margin-top:6px}` with `figcaption{margin-top:6px;width:6ch;overflow:hidden;white-space:nowrap}`. The copy is a negative review specimen, not a verified kit artifact. Inspect it at the same viewport: the result should remain third, but its legend should now be clipped. Do not modify the verified HTML.

For this exact copy, the version 1 visual review declares `intro` and `close` clear with `numeric: null`. It declares `result` clipped and sets `numeric` to `{ "status": "conflict", "ocrText": "7", "reviewedText": "1" }`. The numbers are fixture declarations, not readings produced by OCR. Pass the copy and declaration to `scripts/visual-evidence.mjs` with the copy’s SHA-256, numeric slide ID `result`, and expected IDs `intro close result`. Expect exit `2`, with only `result` held for `legend-clipped` and `numeric-conflict`. The checker does not render or run OCR; the native layout check observes the clipping separately.

### Recorded local observation

Chrome `158.0.8127.88`, 1024 × 1440 CSS pixels, scale 1, offline. The live layout check required all three slides to be visible with non-overlapping vertical bounds, verified the title, statement, number and evidence label on the result, and captured a PNG for each view. The order changed from `intro → result → close` (`02 / 03`, result top 474.39 px) to `intro → close → result` (`03 / 03`, result top 814.39 px). The clipped copy retained that order and failed the legend bounds check. The exact private note text was absent from viewing bytes and rendered text in all three views.

| Exact item | SHA-256 |
|---|---|
| Editable Markdown | `f7d024a1a2f70ff614323cc9d9d2a5348b8eeb6d951310ce58b9bab49e7dcfc6` |
| Reviewed caption variant | `44b8d945a7b1cbf3b63c579806c5d8e8a987e42913fe017d0a637cb18404d90d` |
| Staged candidate | `fcb1bf4e3c593b4199b4be51b4cfc60038a087b0bc4c8aa9a9d3362f607fd167` |
| Unchanged held evidence | `2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e` |
| Unchanged notes input | `c7031d00e47d0cc3f8d98b6c08c32c67f10f0d11d49a51d288620b1fa05bbba6` |
| Before HTML | `a6db288a7fadf50701b3498f02d9233813b70fbd936ce3e299dbbd4bcc2628aa` |
| Moved HTML | `73cd06b937fc8e71dd744fc94e51aaa554424c3fa2294e40face6227ec7e8dd1` |
| Clipped HTML | `a2311e7c0c0c1fbd9b547f392074027736b3f88514d88259c01182ec041e712f` |
| Clipped-copy declaration | `59790ed7f7269381b0b3e6efebd901ace7dfce3f0fb3ac98145b7b1cd20245eb` |
| Before PNG, this run | `ec076b2ba7bec5b451dd062090ea76266dc60366aa72f488b203e2eac5e099d9` |
| Moved PNG, this run | `70b51651fbc0797a017563d748dda4bbaf313ae530de41f7d6d1007a308fcb5a` |
| Clipped PNG, this run | `a58cd74139ff7cbf810dbc12e63e041c14043a44a9eec6c3d0ad41d54bd18242` |

PNG digests identify this observation; different browser versions or fonts can change them. This checks one synthetic HTML deck and viewport. It does not verify print pagination, a native presentation file, OCR accuracy, or release readiness.

<a id="offline-deck-render-and-editability-replay"></a>

## Offline deck checks

Use these synthetic checks to distinguish an approved source, a rendered slide, and an editable slide. A successful build is not evidence that figures fit or that a slide pictured in the export is still editable.

| Check | What the replay measures |
| --- | --- |
| Bilingual revision | Chromium flags a clipped heading and a 13-line overflowing English/French paragraph. The corrected render has no overflow and two lines within the four-line fixture limit. The test records the HTML and PNG SHA-256 for both revisions. The line count is a fixture readability threshold, not a general readability assessment. |
| Beamer figure and citation | Compile both revisions with the same local bibliography. On frame 1, compare the raster bounds of the red placement figure against the citation bounds extracted from the same PDF. Moving only the figure clears the overlap. Both PDFs retain the same citation and ledger text; output includes the source, PDF and raster pins. |
| Defense outline and notes | Print the exact public HTML to PDF and check the three pages against the outline in order. Compare the separate private notes with their approved input; verify the result source and locator. Replacing visible text with a hidden unsupported claim at the same byte length fails the deck replay check. Neither the approved HTML nor the PDF includes the hidden claim or the seeded private note. |
| Editable versus screenshot-only | Render a structured HTML slide, then render its screenshot as the only object of a second slide falsely labeled editable. The two PNGs match in this replay; the second slide has no native heading or paragraph. This is an HTML object and render check, not a test of native PPTX editing or rendering. |
| Shared visual hold | Measure the clipped result legend in Chromium. Windows OCR reads `24` from the same capture, while the pinned synthetic evidence gives `1`. Pass those observations to the existing visual review checker and check that it holds the result for both clipping and numeric conflict. The production public derivative comes from the same source kit and omits the marker present in the separate notes. The instrumented clipped draft is for inspection only. |

### Run in a checkout

Set `AIO_F147_SCRATCH` to an existing disposable offline scratch directory. Opt in to each check with absolute paths to trusted, already installed executables: `AIO_F147_CHROMIUM`, `AIO_F147_PDFLATEX`, `AIO_F147_PDFTOTEXT`, `AIO_F147_PDFTOPPM`, and `AIO_F147_POWERSHELL` (Windows PowerShell with preinstalled Windows OCR language `en-US`). The Beamer observation requires the local Beamer class. From the checkout root run:

```shell
node --test test/research-deck-assembly/offline-deck-render-and-editability-replay.test.mjs
```

The test uses fixed local inputs, separate disposable browser profiles, and no live services. Only the scratch copy permits the inline layout probe; the exported deck's security policy stays intact. Missing opt-in tools skip their checks. Do not treat a skip, exit code alone, or a review of different bytes as a visual pass.

<a id="owner-fit-beamer-report"></a>

## Offline Beamer build report

Use this checkout fixture to distinguish a checked PDF from an earlier PDF, a failed build, and a skipped build. It uses its own minimal tutorial scaffold and the deck bundle's pinned synthetic swatch. It does not replace the reviewed HTML export or accept arbitrary TeX files.

### Replay from a checkout

Set `AIO_TEST_SCRATCH` to an existing disposable local directory. To run the native cases, explicitly set `AIO_TEST_PDFLATEX` and `AIO_TEST_PDFTOTEXT` to absolute paths to trusted, preinstalled pdfLaTeX (MiKTeX or TeX Live) and Poppler `pdftotext`. The LaTeX installation must already have Beamer and its dependencies. Stay offline. The fixture invokes fixed commands in fresh scratch directories with shell escape and automatic installation or generation of missing TeX dependencies disabled. It does not search for or install tools.

From the checkout root:

```sh
node --test test/research-deck-assembly/scripts/check-owner-fit-beamer-report.test.mjs
```

With only scratch configured, the fixture checks explicit missing-scaffold and no-tool reports, and the native subtest skips. A skipped native subtest provides no evidence of a successful or failed compile.

| Case | Required report and evidence |
| --- | --- |
| Intact scaffold | `checked`: pdfLaTeX exits successfully and `pdftotext` reads the expected title and body on exactly one page from the same PDF bytes. The report records the PDF digest. |
| Same scaffold, swatch omitted | `failed`: pdfLaTeX exits unsuccessfully and names the missing swatch. The report has no current PDF reference; the intact attempt's checked PDF stays unchanged. |
| Scaffold absent | `skipped` with `missing-scaffold`: no compiler is invoked and no checked PDF is produced. |

Each `build-report.json` binds the verdict to SHA-256 digests of the exact fixture source and swatch, or `null` for a missing input. The test prints the report digest and then removes the attempt directories. Only `checked.pdf` named by a `checked` report counts as current; compiler intermediates do not. This checks a local build and the visible page text, not cropping, legibility, citation support, or accessibility. For figure placement on the actual render, see [Offline deck checks](#offline-deck-render-and-editability-replay).

<a id="owner-fit-walkthrough-timer"></a>

## Walkthrough timing handoff

From the repository root, replay the grouped fixture:

```sh
node --test test/research-deck-assembly/owner-fit-walkthrough-timer.test.mjs
```

This is an offline check of the [held storyboard handoff](#held-walkthrough-timelines). A pinned synthetic timeout record declares 110 seconds against a 90-second budget, an overrun of 20 seconds. The revised plan ends at 90 seconds and keeps the exact source-linked caveat on the result scene. The handoff still blocks: a separate replay record declares a different exit status, and the result clip is missing. The draft and timeout pins join both checks, while the baseline, replay, and revised plan each retain their own timecodes in storyboard order.

A passing test verifies these record checks, not a real timeout or media capture. No process is timed, no clip is played, and the revised timecodes are not measured. An observed 110-second timeout and a handoff tied to captured run artifacts remain unverified. Use the rehearsal workflow for actual delivery timing; a plan that fits the budget does not clear a blocked handoff.

<a id="synthetic-editable-outline"></a>

### Walkthrough orientation
ID: intro
Statement: Follow the synthetic evidence from its source to this local deck.
---
### Next review steps
ID: close
Statement: Check the source and inspect the print view separately.
---
### Recorded result
ID: result
Statement: The three synthetic pairs had a mean difference of 1 fixture unit.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Offline deck checks](#offline-deck-render-and-editability-replay)
- [Check a moved result in the rendered deck](#observed-moved-result-deck)
- [Check one slide replacement without changing the rest of the deck](#isolated-slide-replacement-and-committee-brief)
- [Native deck clipping check](#native-deck-clipping-and-print-parity)
- [Check five-minute deck exports and timed notes](#native-observed-deck-notes)
- [Offline Beamer build report](#owner-fit-beamer-report)
