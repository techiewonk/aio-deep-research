# Offline evidence-synthesis replays

These examples use fictional puzzle workshops and bibliographic records. The [local helper](../scripts/check-subquestion-trace-and-citation-snapshot.mjs) exports four functions for already-held records, not a CLI. It does not run searches, read source files, assess evidence, or authorize a next step. From the source checkout root, run `node --test test/research-evidence-synthesis/scripts/check-subquestion-trace-and-citation-snapshot.test.mjs`.

## Trace conflicting findings to the subquestion

Pass `traceSubquestions` three lists: `questions` (`id`, `prompt`, `status`, `conclusion`); `searches` (`id`, `questionId`, `round`, `query`, `trigger`); and `findings` (`id`, `searchId`, `studyId`, `sourceSha256`, `locator`, `result`, `relationship`). Round 1 uses `trigger: null`. A later round names an earlier `contradicts` finding on the same question. The supplied conclusion must be `narrowed` or `unresolved`.

The held `Puzzle-A` report has two locators: one for completion, the other for enjoyment. `Puzzle-B` challenges the broad completion claim in timed sessions; that finding triggers the more specific timing query. One replay narrows the conclusion to untimed puzzles; the other retains the initial and later queries and leaves the timing difference unresolved. Coverage lists both studies for completion and only `Puzzle-A` for enjoyment, but the cross-question total is **two distinct declared study IDs**, not three corroborations. The labeled contradiction is to the broad claim, not evidence of disagreement under identical conditions. These labels and conclusions are inputs, not judgments made by the helper.

## Keep applicability and missing results outcome-specific

Pass `certaintyCrosswalk` a `pico` scope (`population`, `intervention`, `comparator`), `outcomes`, and `registryGaps`. Each outcome has an `id`, `kind` (`benefit` or `harm`), `measure`, `results`, and `proposedDowngrades`. A result names its `studyId`, `population`, `applicability` (`direct` or `indirect`), `applicabilityReason`, `direction` (`positive`, `negative`, `null`, or `unclear`), quoted `result`, `sourceSha256`, and `locator`. Use one result per study per outcome. A gap has an `id`, `outcomeId`, `studyId`, `registry`, `locator`, and `status: "results-unavailable"`. Proposals use `domain`, `reason`, and `refs`: use study IDs for `indirectness` and `imprecision`, and gap IDs for `missing-results`. The helper checks that the links resolve on the same outcome and that indirectness cites a declared indirect row.

| Mock outcome | Observed studies | Proposed downgrade reason | Held registry gap |
| --- | --- | --- | --- |
| Benefit: puzzle completion | `Workshop-A` and `Workshop-B` are direct adult studies; `Workshop-C` is a child proxy | The proxy population differs from the adult target | `Workshop-D` completion results unavailable |
| Harm: wrist discomfort | `Workshop-A` is direct; the reported interval spans fewer and more reports | The interval is too broad to resolve direction in the fixture | `Workshop-B` discomfort results unavailable |

An observed null for completion is not the same as an unavailable discomfort result for that study. Neither registry gap enters the observed results; each is linked to a separate proposed missing-results downgrade. The reasons are illustrative, not GRADE judgments. No real registry coverage or certainty grade was established.

## Reconcile a dated corpus and withhold incompatible comparisons

`frozenCorpusTables` takes a `snapshotId`, ISO `capturedOn` date, inclusive `yearWindow`, `yearCoverage` rows (`year`, `status`), and `papers` (`id`, `year` or `null`, `journalCandidates`). Identical metadata for the same declared ID folds once, with both row indices retained; conflicting metadata for that ID is rejected. A missing year and a missing or ambiguous journal go into explicit `null` bins. Six held papers reconcile to six by year and six by journal, each with one unknown. The 2021 bin in this fixture is unavailable and 2024 is unqueried; neither is a demonstrated zero for the underlying corpus.

The co-citation replay exercises the existing held-citation projection on that dated corpus. `C1` and `C2` both cite `R1` and `R2`; the export repeats `C1 → R1`. Both row locators survive, but the `R1`–`R2` edge has weight **2**, one per distinct citing work. The completeness of the held reference lists is separate from coverage of publication-year bins.

`citationSnapshotReport` takes two rows with `id`, `capturedOn` (ISO date or `null`), `provider`, `inclusionPolicy`, `coverage` (`complete` or `partial`), and nonnegative integer citation `counts`. The counts must already be one per included work. In the fixture, journal-only counts give h=3 and journal-plus-proceedings counts give h=2; the policies differ, so no comparison is offered. In the separate replay, `8, 4, 3, 1` gives h=3 and comparison to an undated partial snapshot is withheld. Even matching declared scope is not proof of comparable data quality, and the report never ranks authors. Preserve the frozen source records and their revision pins separately; the table and h-index functions do not verify those pins.
