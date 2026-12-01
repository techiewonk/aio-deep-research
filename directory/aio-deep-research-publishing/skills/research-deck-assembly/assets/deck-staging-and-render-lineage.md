# Stage a deck and check its rendered lineage

A staged outline is not an export, and an export that reproduces byte for byte can still clip a title or legend. Review the editable source, the build receipt, and the exact notes-free derivative separately. Keep any defective derivative for comparison, but hold it from handoff.

## Stage without replacing anything

1. Set aside a writable local copy of the reviewed input packet. Record the SHA-256 of the approved outline and inventory the existing deck, including its local receipt and notes. Use the held claim and evidence files already named by the outline. Do not re-pin changed evidence to make it pass.
2. Edit the Markdown in a separate file. Keep stable slide IDs and leave the reviewed result statement unchanged. The adapter returns editable candidate JSON with the original claim and evidence references. Write that JSON with exclusive creation to a **fresh directory**. It is the only output at this stage: do not invoke the deck builder or copy in notes. If staging fails, discard only the failed new stage; never retry over the existing deck.
3. Check the candidate title, order and intended-use revision. Confirm that the result's claim and evidence IDs and the held bytes still resolve to the approved source. Compare the existing deck and input inventory and hashes with the before-state. Have the author approve content changes before building a separate export.

For example, from the bundle root with a trusted local Node executable, the bundled [synthetic edit](synthetic/editable-outline.md) can be staged as follows in a POSIX shell. Substitute local paths for `WORKSPACE` and `FRESH_STAGE`; the latter must not exist. Copy `assets/synthetic` into `WORKSPACE` without changing the input bytes.

```sh
candidate=$(node scripts/markdown-outline.mjs "$WORKSPACE" outline.json \
  7b2bb6be7043ea1151d3ad30b459f4fd3edd127e666357c0aa2d21b81a51f2ec \
  editable-outline.md) && mkdir "$FRESH_STAGE" &&
  (set -C; printf '%s\n' "$candidate" > "$FRESH_STAGE/outline.json")
```

## Keep the visual checks separate

| Fixture | What to check | Local observation |
|---|---|---|
| Five-slide talk | Sum the durations, then check rendered order, headings, evidence locator and legend against the editable source. | `intro` 55 s, `method` 75 s, `result` 135 s, `scope` 75 s, `close` 80 s: **420 s planned**, not rehearsed. Slide 3 (`result`) shows `/meanDifference` from `synthetic-ledger-v1` and cuts off `Sample group`. |
| Fixed HTML layout | Compare a clean and a defective derivative with the same pinned, first-party CSS. Check slide positions and box sizes; inspect the title and placeholder separately. | Slide 1 (`intro`) cuts off the deliberately long heading and shows `Replace this template copy`. The slide boxes match the clean variant and the approved CSS and outline remain unchanged. |
| Schematic and result | Check held schematic and reviewed PNG bytes independently of the numerical evidence. Compare the exact derivatives rather than relying on unchanged alt text or captions. | The arrow in `method` is shorter in the altered SVG. Its digest no longer matches the held SVG, even though the result statement and reviewed result PNG are unchanged. A separate byte-level mutant changes the PNG and is flagged on `result`. |
| Notes-free derivative and disputed reading | Tie the declaration to the exact HTML SHA-256 and use the slide inventory from the build receipt. Check the private note is present in the local notes output but absent from public bytes and rendered text. | The five-slide HTML holds `result` for `legend-clipped` and `numeric-conflict`: the stipulated OCR record says `7`, while the held source and visible result say `1`. The other slides do not hold. No OCR was run. |

For a minimal standalone replay, inspect the bundled [seed](visual-evidence/seed.html) and [correction](visual-evidence/corrected.html) in a trusted preinstalled browser using a disposable profile, offline, using only the local synthetic files. Then run the two `visual-evidence.mjs` replay commands in the [skill guide](../SKILL.md#inspect-the-synthetic-case-independently). The seed shows `42` and truncates the legend, the correction shows `42` and the full label. The seed's **recorded** `42` versus `24` is a conflict; applying that declaration to the correction is stale, not a new review. For a real print deliverable, follow [the separate print-parity check](deck-timing-and-export-parity.md) on the actual export.

### One local screen-render record

Chrome `158.0.8127.88`, 1024 × 2250 CSS pixels, scale 1. The staged source used for the main derivatives was `e67722be266a3df34967172c7c92c414e31a8ca2d21e7f3d6b2f0c1826cd6f4f`. The numerical claim points to `paired-result` at `/meanDifference`; the held result file is `2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e`. The separate five-slide review record was `365d10ccf50c770647e9127cfcedf0aa9332c6e110e727e3603e097afe9aa6d6`.

| Inspected derivative | HTML SHA-256 | Screenshot SHA-256 |
|---|---|---|
| Five-slide clipped legend | `f8a33faad8bb25d1bdfd821645bcce920e59d6b827220c09e6bef62b17b650f9` | `ad8df310b4c73edf35566d59da2d68f06fba288eee5e28da9d0fd555bbf9bae8` |
| Fixed layout, clean | `262eabc1cd2b8aa4dfceb9e1e68bb4158fb1921835c4e181094b402c6aa08490` | `a6a10cf8fabbc0fcf41dbffe08ee712ef06578e60cfde43ef832469c3d8e8f59` |
| Fixed layout, defective | `574b1d8dc9d4522b1686abe25be280719c001e5126d4c315edc331103aa822cb` | `2cfc23fe90f2cf3dbed3934d467845f7ce6fd2e03328e4d3cef6c69212eb7083` |
| Schematic matches held source | `f91e9cc8911f380cb888593703b34160297e194d20ee32393fd1e2c79f627ddd` | `d44704f10c99b005b7e5f9aadfba2d8a53849355987f79730a9e1c658dd1fd06` |
| Altered schematic | `e47889c51bd5c3f6c7e21adcbba86a289df596758c642a6f902843857183ee93` | `693752cfa3cc1d83a85cf89e6c13479a611e4de0f209d08d9698877425654c85` |

These hashes identify this run, not a portability requirement for screenshot bytes. The layout, clipping injection and SVG insertion are synthetic fixture operations performed after the ordinary HTML build; the bundle does not import templates, edit native presentation files, or automatically validate arbitrary SVG derivatives. This check is not a measured rehearsal, live OCR, a print check of these variants, accessibility certification, or release approval.
