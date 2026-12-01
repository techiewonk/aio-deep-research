# Review exhibits, coverage, mechanics, and lesson sequence

Pin the exact revision of each artifact before transcribing observations. Keep the inventory of expected pages and exhibits separate from what you actually read. A locator should let the owner find the evidence on that revision; when comparing two artifacts, keep both locators and both revisions. This is a scoped internal check, not a peer review, submission, or scientific verdict.

## Manuscript pass

- Compare the number **and** the endpoint at the abstract and table locators. Equal values do not reconcile different events or time points. Compare the supplement cohort with the current cohort for the same population; call it stale only when revision evidence establishes which is older. Check whether the table identifies the denominator.
- Start from each observed Results callout and reconcile its target against the legend. Distinguish a missing panel from a panel that exists but does not carry the quoted observation. Also go in the other direction: an exhibit with no callout is an orphan, while a callout with no exhibit is unresolved. If relevant prose is unread, treat apparent orphans as provisional. A verified text match does not verify the rendering; record rendering as `unchecked` if it was not inspected.
- Read in document order to locate a first abbreviation use and its expansion. Quote the supplied house-style rule alongside the offending text and locator. Do not infer a similarity verdict from this pass.
- Keep severity and requested author follow-up separate from the author's actual decision. Use paired, revision-bound locators and retest any correction against the new revision.

## PDF coverage gate

Record the one-based physical page independently from the printed label read from that page. Never infer the printed label for an unread page. Pair a suspect table reference with the actual table title, using both locators where observed. If an expected page could not be read in the scoped pass, keep it `unchecked`, mark coverage incomplete, and withhold review completion. No extracted text does not prove a page is visually blank or that OCR would fail.

## Adjacent lessons

Pin both lesson revisions and inspect slides in teaching order. Compare symbols for the same concept, then check whether the learner has every input to solve each exercise at the point it is assigned. Use the exercise and later definition locators for a late prerequisite; do not conflate that with a symbol never defined. Rank exercise blockers before notation-only discontinuities, and retest after moving or defining the prerequisite.

## Bounded reproduction

From the repository root: `node --test test/research-manuscript-peer-review/scripts/check-manuscript-exhibit-coverage-and-lesson-sequence.test.mjs`. The checker takes structured, pinned observations rather than extracting them from an arbitrary draft, figure, or lesson. The separate PDF test uses an original fixed three-page PDF and the repository's native text page extractor. It skips unless `AIO_TEST_PDFINFO` and `AIO_TEST_PDFTOTEXT` explicitly name trusted, preinstalled executables by absolute path and `AIO_BUNDLE_SCRATCH` names an absolute disposable scratch directory. Run that check offline. A skip supplies no PDF observation. The test does not perform OCR, inspect figure rendering, or assess similarity.
