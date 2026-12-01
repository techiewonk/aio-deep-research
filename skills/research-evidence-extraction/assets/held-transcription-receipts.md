# Held transcription receipts

Use separately pinned, permitted synthetic records. These checks compare supplied text and locations; they do not inspect pixels, run OCR, validate a translation, or approve transfer.

## Translation alignment

Pin original page and selected original span independently, and pin the derivative page separately. Pair only the same one-based physical page; retain any supplied printed label without using it as identity. Each page selection has exact bytes and zero-based end-exclusive Unicode code-point offsets. Equation spans are relative to their selected passage; the narrow lexer compares literal letters, numbers and operators, treating typographic minus as ASCII minus. An actual minus-to-plus change remains unresolved, not an algebraic or semantic judgment. Retain supplied uncertain terms and review findings at the original anchor; do not cite the derivative as original evidence.

The narrow bilingual line handoff uses a pinned one-based exact line with separate physical and printed labels. It can flag possible loss of French `ne … pas` when a supplied English note contains no recognized negation marker. A warning is not a finding of mistranslation; no warning is not clearance. Review remains pending and transfer unapproved either way.

## Reference-scored transcription

Bind the raw proposal and independent reference to the same held page or image; do not substitute corrections for a reference. Retain page order, locators, languages and unreadable or unavailable slots. Start again at the first unavailable page where the inventory supports resume; a partial sample does not make a page read. Keep the scoring contracts distinct:

| Case | Numerator and denominator | Exclusions and limits |
| --- | --- | --- |
| Held text samples | Per-language sum of Unicode code-point edit distances of raw versus independent reference, divided by total reference characters for that language | Keep accents; an empty denominator is unknown. Corrections are separate. |
| Seeded scan gold | Keep raw and corrected text with their code-point edit counts against held gold; `goldCharacters` includes only scored regions | Pin the original and each page image separately; retain physical/printed labels and region boxes. Illegible regions have no scored gold and any translation of that region stays unresolved. |
| Boxed line handoff | Sum per-line literal whitespace-delimited word edit distances of the original proposal against the separately supplied reference; divide by scored reference words | Bind records by `imageSha256` and line IDs; boxes belong to the proposal. Unreadable lines have null text in both records and are counted separately. No scored words gives a `null` rate. |

None of these records measures native OCR performance or proves a person inspected the image.

## Correction rate and language flags

Keep a raw held page unchanged. Bind each nonoverlapping token replacement to its raw span and page. Divide changed tokens by raw whitespace-delimited tokens and compare to the declared language's threshold. Record declared and observed language; disagreement and crossing the threshold are separate flags. This rate is not error against an independent reference. Reopen at the first unavailable page without counting it as read or substituting another revision.

## Supplied regions and glyph differences

Keep exact region IDs and `[x, y, width, height]` boxes with each text comparison. Flag omitted Unicode minus and digit-subscript glyphs as differences in supplied strings only. The transcription case pins a synthetic image through the manifest and retains a blurred word as pending even alongside unchanged regions. The formula case separately pins a JSON proposal bound by `sourceSha256`; its region entries have `box` and `text`, and the reference supplies a box and glyph string or uncertainty. Leave blurred or ambiguous regions pending. Neither comparison observes the pixels or certifies formula accuracy.
