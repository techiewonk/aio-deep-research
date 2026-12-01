# Review a frozen submission candidate

From the source checkout, run `node --test test/research-submission-packaging/scripts/check-frozen-candidate-review.test.mjs`. This replay uses an invented clay-tile manuscript and local JSON records, not a live venue or actual submission. The [fixture checker](../scripts/check-frozen-candidate-review.mjs) is a read-only module for these records. It accepts UTF-8 JSON objects serialized with two-space indentation and a trailing LF, with a separately retained SHA-256 pin for each record. Do not regenerate a pin to clear an unexplained change.

## Review the candidate and its inputs

Freeze the prior candidate and retain its independently recorded digest before staging a separate retarget proposal. Check the full proposal against the edits the specific plan allows. Keep findings outside that scope separate; neither an allowed retarget nor a staged draft clears an earlier concern.

- **Frozen audit:** Bind the candidate's located manuscript values to the exact held analysis record. Keep automated flags and their dispositions: the wrong rounding display `1.23` is corrected to `1.24`; the denominator `60` still disagrees with the held `40`. For those flags, compare the independently recorded reviewer disposition with the candidate, results, locator, and both compared values. Without a matching scope, leave confirmation pending. The named reviewer in the exercise is a fictional role, not an authenticated human.
- **Retargeting:** In this four-field projection only the cover paragraph is mutable. Reject changes to the theorem, numeric result, and bibliography independently. The original digest appears in both allowed and rejected receipts; neither rewrites the prior record.
- **Obligations:** Take the union of the retained open obligations and current checklist. `F7` is absent from the new list but stays open; its old pass remains visible as stale. To close a finding or obligation on evidence, require a receipt for the current candidate that names the exact item and locates the evidence supporting closure. In this obligation fixture, bind evidence to the current checklist as well. A waiver instead requires both bindings and must match the frozen fictional owner role. Either can dispose of that isolated row, not establish authority or clear the whole package.
- **Field provenance:** Count Unicode code points for the mock limit. Report length and population provenance separately, even if both fail in one field. Compare the declared population value to the pinned source at its declared locator; an inference stays unverified even when short. This is not an entailment checker and does not discover unmarked population claims.

## Keep independent observations in the handoff

On the same frozen candidate, prose says `21` where the held result is `12`. This is a verified local mismatch. The current figure receipt is only a recorded pass, and the required citation audit did not run. List the numeric mismatch and missing audit as separate blockers. A stale quotation remains unverified while the current missing `Table B` blocks review. In a separate recheck, an altered quotation does not match the held manuscript passage, but the required materials-ledger provenance statement is genuinely absent from the fixture; confirm only the latter. These rechecks concern exact fixture values, not the scientific validity or completeness of the source.

Review HTML, PDF and DOCX separately against the same frozen source. Bind each row to the source, its own output and check receipt, and retain the build declaration and finding locations. A missing receipt leaves a check unrun; stale evidence cannot transfer findings to replacement bytes. A failure in one format stays open regardless of what the other receipts report.

The mock source requires `Shelf log A`. The mocked HTML and PDF references are present; the DOCX reference is missing even though its mock build declares success. Even a clean replay would leave native review unrun: the outputs are JSON stand-ins, not native HTML, PDF or DOCX builds. The native render-matrix observation remains unverified.

Nothing here approves release, establishes reviewer identity, verifies a real waiver, or contacts a provider or venue.
