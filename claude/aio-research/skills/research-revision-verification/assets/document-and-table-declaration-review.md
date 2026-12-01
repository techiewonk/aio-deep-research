# Review document and table declarations

Use the bounded fictional fixture dialects rather than general Markdown or HTML parsing. Do not infer an author decision or an observed accessibility outcome from markup.

## Markdown document findings

Keep the skipped heading, broken fragment link, missing table header delimiter and misleading description as separate findings. Reject obsolete revision pins. Recheck the affected locations after mechanical repairs, and keep the description pending until the exact text and location have a matching review declaration on the revised bytes. The fixture declaration does not establish actual author approval.

## HTML table declarations

Record the broken header reference and the absent matching `aria-sort` declaration with selectors. Compare the literal cell values before and after the repair. The checker does not run a browser, operate a keyboard or observe a screen reader; whether the sort state is actually announced remains unverified.

## Packet table declaration retest

Reuse `tableReview` as described in [HTML table declarations](#html-table-declarations). In the packet’s kite inventory, `#cell-a` refers to a missing header ID and `#red` declares ascending sort intent without matching `aria-sort`. The repaired association points to `red`, and `#red` declares `aria-sort="ascending"`. Reject the revised bytes with the original pin, then check the revised pin independently and verify that the literal values stay `08` and `12`. Recheck the original digest. The native accessibility tree, keyboard interaction, and actual screen-reader announcement remain open.
