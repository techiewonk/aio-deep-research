# Fixed-packet manuscript review

Replay a fictional manuscript review with the bundled checker:

```sh
node skills/research-manuscript-peer-review/scripts/check-criteria-crosswalk-and-merged-survey-preflight.mjs
```

The checker reads no external inputs. It emits an evidence-only receipt with exact artifact, heading, excerpt and SHA-256 locators. For this fixture the hashes cover UTF-8 JSON serializations in fixture key order; they are not hashes of external manuscripts. This example is not peer review, venue policy, scientific support, submission, or approval. No analysis is rerun.

## Criteria crosswalk

Use a versioned checklist appropriate to the draft. For each item distinguish **present**, **missing**, **unclear**, and **inapplicable**. Point to the scope statement when justifying an inapplicable item. For a missing item cite the inspected section, not an invented passage. If a disclosure is found only in a supplement, record it there without implying it is in the manuscript. Rank actionable repairs and keep critical omissions visible.

The original fictional venue-year checklist is supplied by the fixed packet. Its reviewed rows locate the seed policy, missing code route and units, supplement-only disclosure, missing source dates, unclear eligibility threshold and inapplicable physical calibration. The screening receipt independently reconciles `10 − 4 = 6`; the figure shows `7`. The checker compares the manuscript digest when deciding whether to reuse a receipt. An edit makes the old receipt stale, even if the edited section did not own the finding. No independently authorized checklist excerpt is supplied; do not substitute the fictional checklist for one.

## Merged survey preflight

Compare the merged definitions with the frozen taxonomy and the exhibit headings with the outline. Route the definition conflict to the taxonomy editor, the placeholder row to the table curator, the missing table to the exhibit editor and the template note to the discussion editor. The receipt preserves both sides of each comparison where present, the exact owners and matching before/after input digests. It does not edit or resolve the findings. Its exact-string and marker checks apply only to this fixture.

## Simulated critique round

Preserve both labeled simulated perspectives verbatim, including dissent. A simulated reader is not a reviewer of record. A separate human disposition must bind to the current manuscript and round; a missing or stale record keeps approval withheld. A structural match alone does not authenticate a person or establish approval. No human disposition is present in this packet.
