# Check three manuscript handoffs against frozen evidence

From the repository root, run `node --test test/research-manuscript-drafting/scripts/check-frozen-manuscript-handoffs.test.mjs`. The replay uses fictional tray studies, venue rules, and reporting fields. It reads no external sources and does not edit manuscripts. Its checker exports three functions for the declared records below; it is not a manuscript parser or a standalone command.

Use `{ text, sha256 }` for pinned inputs; hash the exact UTF-8 text, including whitespace, before comparing revisions. A changed snapshot with the old digest is an input error. The digest binds bytes, not the accuracy or origin of the annotations.

## Abstract: check venue fit separately from fidelity

Supply the frozen abstract and result ledger, a venue cap and heading list with a rule locator, and annotated result slots. Each slot points to an exact quote on a one-based abstract line and names the expected and reported ledger IDs. Record the force of a secondary assertion in its annotation. The toy venue counts whitespace-delimited tokens, including headings, and uses single-word `Heading:` lines; an unstructured variant has no headings. Use the actual venue's rules before applying this convention outside the replay.

Return overflow and missing headings against the venue rules. For result findings, retain the exact quote, line, and expected and reported Results locators. The 156-word case under a 150-word cap reports three distinct problems: six words over, the missing primary interval from Table 1, and conclusive wording for the inconclusive secondary result in Table 2. The other variants exercise a blue-tray estimate in the all-tray slot and primary/secondary results swapped under a missing Methods heading. After correction, recount and remap the revised text; do not reuse annotations against changed wording.

## Review scaffold: build both outputs from one inclusion set

Supply a pinned package with one row per included study and role-specific texts, reporting field IDs, and source locators. Build the narrative count and table rows from that package, not from a count copied out of an earlier draft. The systematic scaffold places eligibility and appraised synthesis alongside an effect-and-appraisal table. The scoping scaffold places scope and evidence mapping alongside a concept-and-coverage table. The toy reporting fields accompany the respective sections; they are not a substitute for a venue or reporting standard.

Compare any carried-forward table's declared count and row count with the new narrative count. The corrected package has two included IDs; the old three-row table leaves the handoff not ready even though the newly built table has two rows. Identical section text after whitespace normalization also leaves it not ready; inspect overlaps in purpose manually when wording differs. The count check does not certify equal-count legacy tables. No PDF is rendered or checked.

## Introduction: keep novelty and contribution claims separate

Pin the paragraph plan, gap and objective annotations, in-scope comparisons, candidate narrower scope, located Results records, the frozen Abstract with its claim inventory, and citation-to-assertion mappings together. Check the universal gap against held near-neighbors of the same topic. The wide-tray comparison contradicts the universal gap; the proposed narrower gap names what the held comparisons do not cover, and the matching objective asks a question about narrow trays. A held comparison at the narrower scope blocks that proposal. No search was done, so do not turn this bounded absence into a claim of novelty.

Check each contribution against its mapped experiment and Abstract counterpart. A planned experiment cannot support a proven claim. For a completed contradictory result, give the Results row locator; if the declared Abstract inventory omits the contribution, also give the Abstract locator. For each supplied new reference, return the prior-work assertion it supports, the source locator, and the recorded reason. Send disagreements and missing evidence back to the owner rather than treating the proposed wording as accepted.

These checks replay declared roles, statuses, quotes, and scope mappings. They do not discover unannotated claims, infer semantic support from prose, perform independent human review, establish access or rights, or show publication readiness. Those observations remain open.
