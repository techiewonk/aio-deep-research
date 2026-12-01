# Keyed codebook export

Generate every representation from the same field records with schema-based IDs, field digests, input locators and the prepared-output digest. Trace derived fields through their inputs and keyed joins. Keep unmatched left rows with null derived values where inputs are missing; an observed unknown code such as `97` is unresolved, not missing. A byte pin is not approval or provenance evidence.

## JSON and JSON Lines pins

Hash the UTF-8 `JSON.stringify` bytes of each field entry before adding its digest. The independent output pins cover JSON and JSON Lines. The receipt records four input rows, one exclusion and two many-to-one room and factor joins. Use the left rows entering each join for its match rate: `2/3` and `1/3`. Count null field values as missing; do not count an unresolved observed code as missing. The derived `adjusted` value is null without minutes or multiplier; its locator follows the multiplier to the exact input revisions and join export.

## Paired JSON and Markdown

Render Markdown from the same JSON field entries, with stable IDs, field and source digests and a separate prepared-output pin. In this paired rendering case preserve the adjusted-field expression and its input locators alongside each join’s matched, unmatched and output counts. The exact bytes and row assertions are independent of the JSON Lines case.

## Contested codebook locators

Keep both revision-qualified section locators for `course-band = 9`. Do not emit a derived category or missing-value replacement while the sections disagree. A locator for another field does not resolve the disagreement.

An unresolved conflict between pinned locators is distinct from a code absent from the dictionary.
