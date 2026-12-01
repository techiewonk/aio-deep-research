# Project-scoped decision lookups

Use these read-only checks to retrieve decision history, attributed evidence, or the fact effective on a given date from a synthetic project snapshot. Supply `access: { project, allowedProjects }` from a caller-authorized context, not from the records being queried. Use unique record IDs and evidence locators within the project. The checks filter rows and artifacts by project before checking locator uniqueness. A pin supplies `locator` and expected `sha256`; the check hashes the supplied artifact `bytes` and compares the observed digest with that expectation. A missing or ambiguous locator is not a byte mismatch. The checks do not authenticate callers, validate record classification, or detect sensitive material copied into an allowed record.

## History

Pass an exact `topic`, `records`, and `artifacts` to `lookupHistory`. It groups active decisions, superseded decisions, and past outcomes separately. A supersession link is retained only if it points to a unique, distinct superseded entry in the same lookup. Closed failures and rejected fixes keep their recorded statuses; the same symptom can have separate outcomes with different causes.

Fix and prevention pins make closure `current` when both match, `stale` when either has changed bytes, and `unverified` when a pin cannot be resolved and neither shows a change. Reconsideration stays on `hold` unless a project-local `newObservations` entry for the record matches the stated condition and supplies matching evidence with a digest distinct from the closure pins. That produces `review-needed`, not a reopened record or a recommendation to repeat the work.

## Evidence retrieval

Pass an exact `topic`, `notes`, and `artifacts` to `evidenceReceipt`. Each returned note has a matching local pin and keeps its author, claim, locator, and recorded review status. A contradiction links two distinct returned notes; it does not decide which claim is true. A note without a matching pin is not retrieved as evidence.

## Effective-date lookup

Pass an exact `topic`, a calendar date `asOf` (`YYYY-MM-DD`), two `facts`, and `artifacts` to `factAt`. The facts need distinct IDs, distinct effective dates, and matching pins at distinct locators. The later row must name the earlier row in `supersedes` and mark the relationship `recorded` or `disputed`. Before the earlier date there is no effective fact. With a recorded relationship, the later fact takes effect on its date, inclusive. A dispute returns both evidence pointers and no winner. An unresolved pair or missing, ambiguous, or changed pins leave the result insufficient. This is a two-fact lookup, not a temporal graph.

## Checkout replay

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs`. The companion test calls the [receipt checker](../scripts/check-project-scoped-decision-receipts.mjs) with supplied synthetic rows and bytes. R44 identifies fixture provenance, not execution of a promotion gate. The replay does not store decisions or grant approval.
