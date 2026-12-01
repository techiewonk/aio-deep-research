# Revision-bound evidence packets

A revision check can invalidate old evidence bindings. It cannot authenticate a source, decide export authority or approve a release. Supply independently reviewed records; the linked replays use invented data.

## Grounded answers

Give each question its passage IDs and missing items. Each passage names the question, role, verbatim excerpt and exact source/revision/locator. Lead with the bounded answer, then cite it and show unresolved items separately. Retain opposing Results and Discussion under comparable scope without judging by section name. A located Methods excerpt can answer a methods question; an unreported subgroup or unavailable supplement remains unresolved. Record differences in scope or definition as such, not as opposition. See the [grounded-answer replay](bounded-evidence-handoffs.md#answer-questions-and-keep-sources-current).

## Exact source revision impact

Use two independently authorized exports with distinct export IDs and stable source IDs. Bind each answer to its old export and exact `{id, sha256}` dependencies. A changed digest replaces the revision and a vanished ID removes it; reopen affected answers and retain their historical anchors. Added sources do not stale old dependencies but can change coverage. Reconcile unknown dependencies manually. This diff only checks supplied records: it does not read source bytes, recover discarded parser input or determine who approved export. See the [revision replay](bounded-evidence-handoffs.md#answer-questions-and-keep-sources-current).

## Rendered packet bindings

Seal each rendered paragraph with its evidence revision, locator, excerpt and disposition. Keep opposing evidence contrary and failed retrieval failed, neither an absence finding. Apply the exact dependency logic above to passage fingerprints as well as source revisions: a changed excerpt or revision reopens dependent claims, blocks the old rendered packet and retains current contrary and failed records. The packet binding and the source export are distinct schemas. Evidence-current never means publication-approved. See the [sealed packet replay](frozen-corpus-adjudication-and-survey-appendix.md#freeze-the-corpus-and-the-rendered-evidence).

## Version 1 session manifest

Declare required output IDs, record present outputs with SHA-256 over each serialized JSON row array, and carry the supplied decision, including `null`, unchanged. A pinned `[]` is a present empty output; a missing required ID makes the manifest incomplete. A session-output pin is not a passage fingerprint or a release decision. See the [manifest replay](frozen-corpus-adjudication-and-survey-appendix.md#preserve-missingness-and-disagreements).
