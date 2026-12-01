# Theme worksheet and search stop

## Capped worksheet and ordered pins

Hold the ordered outline digest from `outlinePin(outline)` separately; never regenerate it to excuse an edited outline. For every outline entry keep ordered anchored passage IDs, reviewed stance, distinct-work minimum, the held digest from `sectionPin(outlineSha256, id, orderedPassages)` or `null`, and a same-section unrun follow-up ID if needed. A digest binds ordered evidence, not reviewer identity or approval. If a citation changes, compare with the old digest and flag the affected section stale; other sections are unaffected.

Distinguish a completed exact zero, a failed search (`terminal: false`, `count: null`, failure reason) and an unrun search (same flags, no failure). Partial pages are outside this replay. A failure spends cap; an unrun follow-up does not. At the cap, a section below minimum distinct works must point to a narrower unrun search. Lists in this replay are capped at 32. A two-edge shared-reference chain (seed and new work each cite the same reference) identifies a candidate; only the section’s independently located supporting and contrary passages from those two works support a comparison. In the ramp fixture, the roll-distance comparison is retained, but the thin distance-marks section stays held after an exact zero and a failure. See the [worksheet replay](theme-worksheet-and-interaction-snapshot.md#theme-led-worksheet) and the [distinct worked worksheet with embedded records](theme-led-survey-worksheet-example.md).

## Taxonomy and search stop

Wrap the same worksheet inputs with taxonomy rows (`sectionId`, `passageId`, `reason`) stating why the passage anchors the theme. Retain supporting and contrary locators, the cap and the thin section that triggered the unrun follow-up. Mark a failed source unavailable, not a completed zero or an unrun query. Limit gaps to searched coverage. The report does not start a new search. See the [taxonomy replay](bounded-evidence-handoffs.md#preserve-the-search-stop-in-the-theme-report).
