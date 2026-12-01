# Figure planning record checks

Use this supplement when planning alternatives, checking a graphical-abstract brief, or carrying project conventions across outputs. Supply revision identifiers that refer to fixed records. The checks consume structured records only: they do not inspect an image, interpret prose, certify review, grant rights, or publish anything.

## Compare approaches on one ledger

Record the ledger revision and the supported directed relationships. For each grouped or small-multiple option, keep the layout, ledger revision, relationship list, and an issue with its location. A palette change alone is not another approach. Leave an option out of the comparison set if it uses a different ledger revision or imports a relationship absent from that ledger. To complete a visual comparison, render both remaining options from that ledger at the intended size, pin both exports, and record an observed issue for each. The offline fixture supplies issues but does not render either option.

## Source-bind a graphical abstract

Pin the abstract revision and give each source sentence an ID and verbatim text. Bind the method and outcome panels to their respective sentences. For each arrow, record its direction, kind, and supporting sentence ID. Check the proposed arrow against an evidence relationship recorded for that revision, including both endpoint sentence IDs. A method sentence and a result sentence alone do not establish causation. Resolve rejected arrows before illustration; passing the record checks is not a review of the evidence interpretation.

## Carry conventions across drafts

Keep an optional register with a revision and stable IDs for approved values, their scope, and rejected alternatives. Pin the same register revision from the deck and manuscript drafts. Describe each use with the convention ID, subject, observed value, and an exact draft locator. For example, a deck caption using “standard deviation” instead of “95% confidence interval” for mean folders per shelf changes the uncertainty meaning; a legend using “proved” instead of the approved “observed” uses a specifically rejected alternative. For a cohort encoding, pin the complete mapping rather than just the line styles. Findings keep the approved row, observed value, register revision, and affected draft revision and locator. The checker compares exact annotated values; it does not scan draft prose or infer conventions that were omitted from the input.

## Assemble an offline reading-pack manifest

Pin one paper revision, its source excerpts and locators, and the review record for that revision. Number the planned pages and retain their original numbers, roles, source cues (locator and exact excerpt), and captions. Tie each recorded approval to a digest of the page's ID, revision, number, role, paper revision, locator, quote, and caption. In the fictional fixture the manifest includes pages 1 (overview), 2 (mechanism), and 4 (result) in order; page 3 (detail) stays open. An edited caption no longer matches the recorded approval. This is a manifest, not a rendered pack or a record of real human review.

## Invalidate proof after a poster edit

Follow [After a poster edit](native-observed-poster-fit.md#after-a-poster-edit) for the rebuild and review procedure. The offline byte receipt is not a native observation: it does not reopen the master or verify the PDF.

From the checkout root, run `node --test test/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.test.mjs`. The fixtures are fictional and this is a proposal pending independent verification.
