# Figure composition and poster handoff

## Bind panel revisions to a publication export

1. Assign ordered slots to distinct ledger slices before composing. Each panel records its slice revision, transformation, caption value, and description. For intervals, record the low and high values, method, and source; compare those fields with the ledger. Record any excluded slice and the reason for its disposition. An exclusion in the fixture does not represent authorization for a real exclusion.
2. For adapted conceptual content, record the reference and transformation, and label the panel and caption as conceptual rather than measured. Do not take an empirical value or relationship from a stylistic reference.
3. Pin each complete panel record against its exact slice contents. Pin the composite against the ordered panel pins, layout, captions, exclusions, and exact output bytes. After a change, clear the corresponding panel review and the composite review; keep unchanged panel pins. A digest match is an identity check, not approval to publish.
4. Generate the vector PDF and raster PNG from one set of drawing commands. Check the PDF page width in physical units, the PNG pixel dimensions and pixels-per-metre metadata, and both file digests. Check the LaTeX include relative to the manuscript directory. Inspect label order, redundant non-hue encoding, glyph size, and clipping on each actual final-size proof; pixel probes in the checkout fixture do not substitute for that inspection.

The bounded compositor handles two or six authored panel records. It draws simple folder counts and conceptual shapes, not externally authored plot files. The 85 mm and 300 dpi fixture checks generated PDF/PNG bytes and resolves the LaTeX path within an in-memory package; it does not run TeX, inspect arbitrary PDFs, validate a venue profile, or record human approval. For another venue, set width and resolution independently and retain any untested final-size checks as open.

## Compare alternatives without importing claims

Use the existing grouped versus small-multiple record check to compare candidates on one ledger revision. It rejects a palette-only variant and requires an issue and locator for each option. A retained style choice additionally needs a permitted reference revision, a feature within its permitted scope, and a locator in the candidate. Test the relationships in the candidate against the evidence ledger separately: permitted spacing guidance cannot support a borrowed causal arrow. Render and inspect the selected alternatives before claiming that a layout issue occurred in a real export; the existing comparison fixture uses supplied observations only.

## Separate poster placement from print and source checks

For a single band of left-to-right columns, record the physical trim, panel boxes in millimetres from the upper-left corner, and the intended order by object ID. Compare the x-order to the plan; boxes that reach beyond the trim are placement findings, not proof that a delivered PDF clipped the panel. Bind result wording back to the exact claim register; a changed clause is sent back for review rather than interpreted by the checker. Native editability, rotation, and readability need separate inspection.

Reuse the existing trim-and-credit proof for A0 PDF trim, credit clipping, declared-font substitution, and the separate flattened-master gate. Reuse the existing poster digest invalidation check to require a new export or reopen overlap and physical-size checks after editing. Its byte stand-ins do not prove that a native editable file was reopened or the revised PDF inspected.

From the checkout root, the local acceptance commands are:

```sh
node --test test/research-figure-planning/figure-composition-and-poster-placement.test.mjs test/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.test.mjs test/research-figure-planning/poster-trim-and-credit-proof.test.mjs
```
