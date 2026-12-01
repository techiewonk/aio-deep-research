# Scoped accessibility retest cases

Compare the same checks at the same locations on two pinned builds. Keep source inspection, observed interaction, and untested scope separate. A newer build does not close a finding unless the relevant check passes again on that build.

## Fictional rain-gauge supplement

The source-only rehearsal compares three versions of a small, local HTML document. Each version has different bytes and its own SHA-256. All three use the same review plan. The check reads fixed source fragments; it does not render the document, run an accessibility scanner, or perform keyboard or assistive-technology tasks.

| WCAG 2.2 check and locator | Build A | Build B | Build C |
| --- | --- | --- | --- |
| 1.3.1 · `#title`, the visually styled main heading | Fail: marked as a paragraph | Pass: now an `h1`; resolved | Pass |
| 1.3.1 · `#daily`, declared direct subsection of `#readings` | Fail: marked `h4` under `h2` | Fail: remains open | Fail: remains open |
| 3.3.3 · `#range-error`, fixed invalid-input state with a known valid range | Pass: names the allowed range | Fail: says only “Invalid input”; introduced | Pass: restores the range; resolved for the copy check only |
| 2.1.1 · `#plot-data`, Tab to summary and Enter to reveal values | Not tested | Not tested | Not tested |
| 2.1.1 · `#apply`, Tab to Apply and Enter to submit | Not tested | Not tested | Not tested |
| 3.3.3 · `#range`, enter 8, find the correction, then retry with 7 | Not tested | Not tested | Not tested |
| 1.3.2 · `#annex`, read the note before the units | Not tested | Not tested | Not tested |
| 4.1.2 · `#plot-data`, separate fixture probe | Not run | Scanner error (injected for this exercise) | Not run |

These mappings are limited to the declared cases. A skipped heading level is not by itself a universal failure: here the plan identifies a specific parent and direct subsection that the markup should express. For the recovery copy, the valid input is known and the example inspects only the wording in the fixed error state. It does not verify that anyone can find the message or successfully retry.

A separate record-only example feeds the reconciler a modeled plot pass and a modeled Apply failure. These show how to keep keyboard receipts at distinct locators. Neither is an observed task result. In an actual review, record focus, activation, and the visible result for each task; if it was not performed, use `not-run`. Do not convert a scanner error into a clean result or treat a previously untested check as a proven regression.

## Record and retest

1. Freeze the baseline and candidate bytes and the `document-accessibility-plan`. Give each check a stable ID, method, criterion and exact locator. Bind each `document-accessibility-receipts` record to its build hash and the plan hash. Retain the baseline receipt digest independently.
2. From the skill bundle, run `node scripts/check-document-accessibility-retest.mjs CANDIDATE BASELINE PLAN BASELINE_RECEIPTS CURRENT_RECEIPTS RETAINED_PLAN_SHA256 RETAINED_BASELINE_RECEIPTS_SHA256`. `introduced` requires a prior pass on the declared check; `resolved` requires current passes at the same criterion and location on changed bytes. `carried` keeps the previous finding open. A same-size byte change still invalidates the old receipt. Collect fresh evidence instead of refreshing pins to reuse it.
3. For the scoped draft, use `node scripts/draft-accessibility-statement.mjs ARTIFACT PLAN RECEIPTS BRIEF RETAINED_BRIEF_SHA256`. Pin the artifact, plan and receipts in the brief and list the annex check explicitly as untested. For Build B, the draft names WCAG 2.2, the two source-level barriers at `#daily` and `#range-error`, and the untested annex at `#annex`. Keep the scanner error and other unperformed tasks visible as gaps. A changed build cannot reuse this statement's evidence.

This is a local disposition for named checks on named bytes. It makes no determination of legal applicability, overall conformance, or release readiness.
