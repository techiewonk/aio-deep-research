# Hand off partial local evidence without filling gaps

Use only material that the project is permitted to retain. Keep source identity, revision, exact locator, coverage, and interpretation separate. The fixture uses fictional administrative and classroom records only. It does not read real archives, acquire media, convert files, consult providers, authorize an action, or verify scientific support.

From the source checkout root, run `node --test test/research-evidence-extraction/partial-held-evidence-handoffs.test.mjs`. The local module `scripts/check-partial-held-evidence-handoffs.mjs` takes in-memory records; the test supplies the example shapes. Text records use `{ sourceId, version, sha256, text }`, with an independently recorded digest in use outside a fixture. Quote locators are one-based lines of exact UTF-8 text, excluding the line separator. The module reuses the existing held-text check rather than inferring meaning from matched bytes.

## Archival copy and editions

Capture the finding-aid handle and custody sequence first. Record an undated copy as undated, even when the paper-stock and transfer entries bound when it could have been made. Keep both bounds tied to exact entries. These are bounds on the later copy, not a date of the original event or proof of authenticity. Cite the diplomatic and modernized editions separately; a generated term needs its generator revision and the modernization passage, with a link back to the diplomatic passage. For example, a list derived from the editorial change `Sette → Set` does not attest the modernized token as historical vocabulary.

Set the comparison windows and record which years have surviving entries. The example compares an early three-year window with one surviving entry and a late three-year window with three. Years 1902–1903 remain uncovered, not years with negative evidence. Compare the surviving documents only; different survival limits any comparison of totals or frequencies. Mark a later label as an anachronism risk in the earlier window; the supplied first-attestation boundary is a fixture input, not an independently verified history of the term.

## Timed local text exports

Check permission to use the exact media and export separately before handling them; `fixture-local` only describes the synthetic test scope. Record the media ID, export identity and revision, conversion revision, and playlist membership (`null` when unknown). Use half-open intervals in integer milliseconds and keep the expected and reported intervals separate. Preserve the timing origin: caption or recognition export. Record any caller-declared recognition capability separately, including when none is declared; the fixture does not verify that declaration. Mistiming or low-confidence text stays reviewable with the original text and exact export locator. Keep translation and its revision alongside the original, never in its place. Preserve a literal inaudible marker without supplying words. If an interval has neither captions nor permitted recognition output, report it as unavailable. The fixture starts from authored text exports; it is not evidence of audio conversion, timing against a recording, translation accuracy, or actual tool availability.

## Chapter boundary and claim chart

For a supplied edition, declare inclusive printed-page windows before taking notes. Keep the held-page inventory, located quotations, and unavailable pages per chapter. Page 9 in the second chapter of the fictional handbook is not supplied; a cumulative takeaway remains an interpretation of held excerpts, not an observation from page 9 or a full-edition summary. This fixture takes pre-extracted page text and does not check original page images or convert a book.

Reuse the [held claim-chart helper](held-tex-inventory-and-line-receipts.md#check-held-text-records) for a literal element-to-passage chart. A found phrase has a precise locator; a missing element or referenced exhibit stays unresolved. Text diagrams are not inspected figures. The chart does not assess infringement or validity.

## Cached identity and property receipt

Use a fixed educational cache release and stable record keys. Keep all candidate IDs for a shared alias until an exact disambiguating key is supplied. `no-match` applies only to the supplied alias index. For a resolved key, distinguish a current held record with a `missing-property` from an `unavailable-record` or `stale-record`; neither of the latter is verified. For each present property, retain the endpoint definition, value, unit, measured or derived status, and exact cache locator along with record ID and release. Equal numeric values do not make endpoints interchangeable. The classroom flake cards are fictional compound-catalog stand-ins with generic counting properties, not chemical measurements, public database records, or support for a scientific conclusion.

Clinical-source fidelity, actual media input/conversion, and verification against real reference-compound snapshots are outside this fixture. Missing evidence remains open.
