---
name: research-deck-assembly
description: Assemble an editable research outline into an offline viewing deck and notes-free print layout with reviewed evidence links. Keep private presenter notes separate and verify the exact export without overwriting earlier decks.
---

# Assemble an evidence-linked deck

Use a permitted local workspace and an approved public outline. Keep the notes file and review records private. This bundle exports one standalone HTML file; it does not make slides from an unreviewed manuscript, assess scientific support, or authorize sharing. Use the viva preparation skill for timing and rehearsal and the figure audit skill for review of the actual render.

## Freeze the input packet

- Use a `reviewed-research-deck` version 1 JSON outline with `title`, `useRevision`, and an ordered `slides` list. Slide IDs must be unique. Each slide has `id`, `kind` (`orientation`, `result`, or `takeaway`), `title`, and `statement`. Use plain single-line text. A result slide also names `claimId` and `evidenceId`. The first implementation supports one result slide and up to 24 slides; orientation and takeaway text still need human review for new claims.
- Pin `claimWorklist`, `claimReceipt`, and `heldEvidence` using local file `name` and `sha256`; `heldEvidence` also supplies its `id`. Use the saved version 1 claim review worklist and matching receipt from the claim-audit skill. The result statement must exactly match the measured claim with current recorded support. Keep the held evidence bytes at the referenced revision. This tool does not run the claim reviewer or authenticate the supplied support.
- Use `figure: null` or one reviewed PNG. Supply its `id`, local `name`, `sha256`, `width`, `height`, `caption`, `alt`, `rightsWorklist`, and `rightsReceipt`. The two rights refs use `name` and `sha256`. The `useRevision` must match the reviewed intended use; the recorded figure digest must match the actual embedded bytes. Required credit from non-original components appears with the caption. Check source/figure lineage and rights separately before creating a public outline.
- Use a separate version 1 `research-deck-notes` file with `notes` entries containing `slideId` and single-line `text`. Supply one entry per slide, even if its note is empty. Reorder the outline, not the note IDs. Do not put private information in approved public text, captions, evidence locators, or credits.

## Stage edits from Markdown (optional)

Start with a trusted SHA-256 pin for the exact reviewed outline JSON bytes. In a copied local workspace, create a UTF-8 file like [the synthetic edit](references.md#synthetic-editable-outline). Each slide has exactly three lines: `## Title`, `ID: stable-id`, and `Statement: Plain text`. Separate slides with a line containing exactly `---`. Use LF or CRLF, no blank lines, and at most one final newline. Titles and statements accept letters, combining marks, numbers, ASCII spaces, and this punctuation only: `.,;:!?'"’‘“”()–—%+−=-`. No front matter, links, emphasis, inline HTML, comments, or notes fields are recognized.

Include each reviewed ID exactly once. The order of the sections controls slide order. Edit slide titles and orientation or takeaway statements, but copy the result statement exactly. Keep claim and evidence references in the pinned outline and keep presenter notes in the separate JSON; the adapter never reads that notes file. Review edits for new claims and private content before building.

```sh
node scripts/markdown-outline.mjs WORKSPACE outline.json REVIEWED_SHA256 editable-outline.md > WORKSPACE/candidate.json
node scripts/deck.mjs build WORKSPACE candidate.json notes.json candidate-deck
node scripts/deck.mjs verify WORKSPACE candidate.json notes.json candidate-deck
```

Replace the placeholders and use a fresh candidate filename (never redirect over a reviewed input). Continue only if the adapter succeeds; its stdout is candidate JSON, not a review decision. Build and verify still check the held claim, result and figure inputs. This adapter is not a general Markdown parser, native deck importer, visual checker, or OCR tool.

## Build and replay

From this bundle, the following example builds a new directory inside the [synthetic workspace](assets/synthetic/outline.json). Use a copied, writable workspace for the fixture when the installed bundle is read-only.

```sh
node scripts/deck.mjs build assets/synthetic outline.json notes.json example-deck
node scripts/deck.mjs verify assets/synthetic outline.json notes.json example-deck
```

All input references are plain top-level basenames. The tool accepts bounded regular files only, hashes the read bytes, rejects duplicate JSON keys, and refuses an existing output directory. Do not refresh a review or substitute another digest merely to make changed input pass.

| Path inside the output | Use |
|---|---|
| `public/deck.html` | Standalone local viewing deck. Print CSS keeps the same slide order without the navigation. |
| `private/speaker-notes.json` | Local notes associated by slide ID. Do not share with the viewing deck. |
| `private/build-receipt.json` | Local evidence, slide ordering, and artifact digests; written last. |

Verify against the same frozen input and exact output inventory. Keep screenshots and print exports outside that inventory. Inspect the actual slides and every page of a local print preview. A matching receipt is byte-level verification, not visual QA, accessibility certification, or approval for public release. Native presentation formats, running OCR, and imported templates are outside this slice.

- [Check scene and review coverage](references.md#deck-scene-and-coverage-handoff): retain distinct narration, displayed evidence, hidden-slide, and untested playback findings.
- [Retest overflow and planned timing](references.md#deck-overflow-and-timing-retest): tie warnings to the exact source slide and verify the corrected render separately from the time plan.
- [Check staged deck and render lineage](references.md#deck-staging-and-render-lineage): preserve the prior deck, locate clipping and placeholders, and reject a rendered figure that no longer matches its source.
- [Plan evidence-linked talk decisions](references.md#evidence-linked-talk-decisions): tie the request, options, timing, and backup slides to held records without overstating an uncertain result.
- [Replay timed notes after a figure revision](references.md#deck-notes-revision-proof): check notes against the exact figure before building, withhold numeric wording while visual evidence conflicts, and inspect the notes-free render.
- [Check timing and export parity](references.md#deck-timing-and-export-parity): distinguish planned duration from rendered readability, and verify slide count, order, and content on the exact PDF.

## Check declared visual findings (optional)

Use `scripts/visual-evidence.mjs WORKSPACE DECK.html REVIEW.json SHA256 NUMERIC_SLIDE_ID EXPECTED_SLIDE_ID [EXPECTED_SLIDE_ID ...]` for the narrow case of legend clipping and one OCR-versus-reviewed numeric comparison. Point it at a copy of the notes-free HTML and a review JSON in a permitted local workspace; use top-level basenames. Supply the SHA-256 of the exact current deck bytes and the ordered slide IDs from your verified build or independently checked inventory, **not** from the review being checked. Also supply the ID of the slide that requires numeric comparison. The checker does not derive or verify that inventory from HTML.

Use the version 1 `human-declared-deck-visual-review` envelope shown in the fixtures below. Record the reviewed deck's `deckSha256` and exactly one finding per expected slide. Record `legend` as `clear` after checking all legend text (or confirming there is no legend), `clipped` if any is cut off, or `unknown` if not determined. Set `numeric` to `null` on other slides. On the designated slide, use `numeric: { status, ocrText, reviewedText }`: `match` for identical strings, `conflict` for different strings, or `unknown` if evidence is missing or unconfirmed (use `null` for unavailable text). For determinate findings, each text is one ASCII integer or decimal (optional leading sign, optional trailing `%`, up to 16 digits on either side of the decimal point); compare exactly, without trimming, rounding or normalization. Only compare records for the same label and rendered revision. Preserve disputed records separately; never overwrite OCR text or rebind stale findings just to get a match.

Exit `0` (`declared-checks-clear`) means only that all supplied declarations passed these checks. Exit `2` (`held`) lists affected slide IDs and reasons; do not treat them as visually ready. Exit `1` rejects the packet (including unreadable inputs, duplicate JSON keys and changed deck bytes); it yields no clearance. The checker does not open a renderer, perform OCR, see clipping, validate the reviewer, read private notes, certify print output, or authorize numerically specific notes or release.

### Inspect the synthetic case independently

1. Open [seed.html](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/seed.html) and [corrected.html](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-deck-assembly/assets/visual-evidence/corrected.html) locally and offline in the same desktop browser at 100% zoom (for example, a 1024px-wide viewport). These original standalone specimens have no notes or external assets. Record the renderer/version, viewport and zoom; check actual rendered output rather than HTML/CSS source. Check `intro`, then `result` (HTML IDs `s-intro` and `s-result`).
2. On `result`, look for the end of the `Sample group` legend and independently transcribe the outlined digits before looking at either review JSON. The fixture is designed to clip the seed legend and to show the full label in the corrected revision; the image is designed to read `42` in both. Record what you actually see, not these expectations. The seed record simulates a dispute (`42` as recorded OCR, `24` as the disputed review); neither is an observed result of this gate. The corrected record simulates a repeat review for the changed deck, using a stipulated OCR entry and a matching human entry. Do not run OCR for this replay.
3. Replay the supplied [seed](assets/visual-evidence/seed-review.json) and [corrected](assets/visual-evidence/corrected-review.json) declarations from the bundle root. A separate actual inspection can write fresh review records for those same pins; keep the synthetic seed records intact.

```sh
node scripts/visual-evidence.mjs assets/visual-evidence seed.html seed-review.json b4d09d3304ae41116c038a313ffdfe5ef088c52e4fa4d308afa982c9fdfe5062 result intro result
node scripts/visual-evidence.mjs assets/visual-evidence corrected.html corrected-review.json 4efbdf86e6c626d28ef027632a516c10f1d3fdc3428189a4aaa1b80c20582599 result intro result
```

Expected gate results: the seed holds `result` for both `legend-clipped` and `numeric-conflict`, while `intro` remains clear; the corrected packet clears both slides' declared checks. Reusing the seed review with corrected bytes is stale and holds both slides. These replays test only the declaration handling. Actual render inspection and any print check are separate.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

## Additional held-record replays

- [held research talk](references.md#held-research-talk)
- [held walkthrough timelines](references.md#held-walkthrough-timelines)

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
