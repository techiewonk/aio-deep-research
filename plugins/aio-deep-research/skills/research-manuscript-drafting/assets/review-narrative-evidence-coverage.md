# Keep the supported review narrative separate from provisional claims

Freeze the work IDs before drafting. Give each ID one access disposition, including works that contribute no usable passage. In the synthetic replay, an abstract can be held and pinned without qualifying as inspected full-text evidence.

| Frozen work ID | Verified fixture state | Narrative use |
| --- | --- | --- |
| `work-rill` | Held and inspected; line 2 has a recorded appraisal. | Supports only the declared description of the inspected tray. |
| `work-scree` | Abstract only; abstract bytes are pinned but no full-text passage was appraised. | Remains in the coverage record; cannot support the narrative. |
| `work-dell` | Inaccessible; no held snapshot. | Remains in the coverage record; cannot support the narrative. |

The supported narrative is: “In the inspected tray, 3 of 8 clay tiles split.” It links to `work-rill`, `Tray log, line 2`: “Three of eight clay tiles split in this tray.” The review binds the exact passage to the held source digest, locator, passage digest, and draft revision. “Half of the tiles split in every tray” stays in a separate provisional list. The abstract and inaccessible work cannot substantiate it, and the appraised passage describes only one tray.

## Replay in a checkout

From the repository root, run:

```sh
node --test test/research-claim-audit/review-narrative-evidence-coverage.test.mjs
```

The replay checks the frozen IDs against the mixed-source packet, checks the extracted excerpt against independently specified bytes, and passes it to the appraisal checker. The claim-coverage check then verifies the declared links: `tray-description` has `recorded-support` and `all-trays` has `review-needed` because both attempted links are `ineligible-evidence`. The overall claim worklist intentionally returns `not-ready`. Substituting a different passage in the same source revision makes the support declaration stale. The test passes when those limits are preserved, not when every assertion is supported.

All inputs and reviewer declarations are synthetic. This replay does not search for omitted works or claims, perform an independent appraisal or entailment review, or approve a manuscript. If the draft, held source, or appraised passage changes, reopen review for that revision rather than reusing the old declaration.

## Synchronized review scaffold

Build the narrative and table from a single frozen inclusion snapshot. Give each included study one row and keep the role-specific text, reporting field IDs and source locators. For a systematic review, pair eligibility and appraised synthesis with effect and appraisal rows. For a scoping review, pair scope and evidence mapping with concept and coverage rows. These fields do not replace a reporting standard, and inclusion alone does not make unappraised text evidence. Use the [outline handoff](review-outline-evidence.md#synthetic-example) for blocked claims.

In the [two-study replay](frozen-manuscript-handoffs.md#review-scaffold-build-both-outputs-from-one-inclusion-set), a carried-forward three-row table blocks the handoff: compare its declared count and actual row count with the newly generated narrative count. Equal counts alone cannot certify parity of the old and new sets. Flag identical text after whitespace normalization; inspect differently worded overlaps in purpose separately. No render was checked.
