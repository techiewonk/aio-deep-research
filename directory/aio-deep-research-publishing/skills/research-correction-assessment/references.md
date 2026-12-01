# research-correction-assessment references

Worked examples and method guides for the research-correction-assessment skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="correction-chronology-and-failure-chain"></a>

## Correction chronology and failure chains

Use these checks when preparing a research correction impact record. Keep the published version, affected output and responsible owner from the assessment; attach these records alongside the proposal. They do not submit a correction or replace the assessment's check of the prior and corrected evidence.

### Record administrative and scientific status separately

Give `correctionTimeline` an event list. Each event has a unique `id`, a canonical UTC `at` timestamp (including milliseconds), a `kind`, and a `locator` within the retained evidence. Use `ticket-closed` for administrative closure and `supplement-unavailable` when the replacement is not present. A `supplement-available` record and an `independent-verification` record must each name the exact supplement byte digest (`revision`, lowercase SHA-256). Only a later, passing verification record (`passed: true`) for the currently available revision qualifies as verification recorded. Conflicting availability events at the most recent availability timestamp leave scientific resolution pending.

In the fictional inventory study, the ticket log closes the case on day one; the supplement register still shows no replacement on day two. Report those entries in chronological order, with administrative status closed and scientific resolution pending. Even a subsequent availability record alone is not verification.

### Trace a dropped-input finding

Give `assessFailureChain` typed `nodes` (`cause`, `failure-mode`, `result`, `downstream-effect`), directed `edges` (`id`, `from`, `to`, `support`, optional `locator`), and the two endpoints `causeId` and `resultId`. Mark an edge `observed` only if evidence directly supports the link; it qualifies only with a locator. Record suspected links as `hypothetical` and unsubstantiated links as `unsupported`. In the fictional study, the import log links a dropped input to an incomplete batch, and a comparison row links that batch to the reported total. A possible effect on a later summary remains unsupported. The checker reports located edges on observed paths to the affected result, unsupported edges upstream of that result, and downstream effects reachable only through unverified links. A cycle anywhere in the submitted graph, missing observed path through a failure-mode node, or unsupported edge upstream of the affected result leaves root cause pending. An unsupported downstream effect need not invalidate an otherwise supported finding about the earlier result.

Both checks operate on supplied records only. Locators are not opened, claims of observation or independence are not authenticated, and fictional fixtures do not demonstrate actual scientific resolution, approval, human review, or release.

From the checkout root, the local acceptance command is `node --test test/research-correction-assessment/scripts/check-correction-chronology-and-failure-chain.test.mjs`.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Correction chronology and failure chains](#correction-chronology-and-failure-chain)
