# Reconcile held evidence without filling gaps

Use these patterns on local records already permitted for review. Keep the owner skill's exact-version and locator checks, including separate page and document identities. Use progressive held-paper reading to obtain selected passages; a held passage by itself is not an answer. Prepare the records first: check identities, revisions and locators, use ISO calendar dates, and use zero-based UTF-16 offsets with an exclusive end for the replay's in-memory spans. The replay uses fictional school and administrative records only. It checks record handling, not provider access, actual OCR, legal status, clinical interpretation, or scientific support.

## Identity and term receipts

- Pin the vocabulary revision and the cached study index. For each term, retain the raw row and locator, all candidate IDs, and each candidate's index locator and study IDs. Report **confirmed** only when a single candidate has an explicit source identifier and a retained study link. A sole candidate without that confirmation is **tentative**; multiple candidates remain **ambiguous** even if a first hit looks plausible. Only a well-formed empty candidate list means **no-match**; preserve a malformed row and its locator as **malformed**.
- For text annotation, retain the exact mention and context spans with the pinned vocabulary revision. Context may support one candidate without removing the alternatives. If context cannot distinguish the candidates, abstain. Presence is a separate assertion: a locally negated mention can identify a term but must not become a present feature. Record polarity from the located clause, not from the vocabulary entry.

## Dated and versioned records

- For a fictional registration family, group events by jurisdiction and keep the as-of date explicit. Keep every date, event ID, and locator. Contradictory dates for the same event leave that jurisdiction unresolved if they could change the as-of history; neither a future event nor another jurisdiction supplies a missing state. This is not a rule for determining real legal status.
- Keep original and amended filings separate by filing ID and revision, with explicit amendment lineage. Compare fact context before reconciling: entity, concept, unit, period, and dimensions must agree. Even then, retain the two located source records. Do not overwrite a fact from a different period.
- For saved guidance search pages, retain query, snapshot revision, inspected pages and missing pages. Group repeated titles as possible duplicates only. Keep each revision's status and access state; an unavailable final stays unavailable even if the draft is held. Do not infer completeness beyond the saved scope.
- For versioned annotation exports, reconcile one checked subject and context at a time. If release/build versions cannot be linked to the same subject, keep the records separate. Retain each assertion, its locator, review level, release, and build. Discordant assertions stay visible without a consensus; a missing assertion is separate from coverage. Low coverage is not zero and a measured zero must retain its value and unit. The example uses inventory annotations, not variants or submissions to a registry.

## Selected passages and page quality

- Hand off an already held OCR page with its raw text unchanged, declared and observed language, and each proposed correction bound to that page and raw span. This replay uses nonoverlapping token replacements: changed tokens divided by raw whitespace-delimited tokens, compared against the declared language's threshold. Language disagreement and a rate above the threshold are separate review flags. Reopen from the first unavailable page; do not put that page in the read set or retry from another version by default.
- Answer each subquestion independently from the selected held revision. Retain the precise locator and quote for each answer and state the inspected scope. The helper checks whether a supplied answer is copied from the selected passage; the reviewer still decides whether it answers the question. Mark an unsupported subquestion unknown within that scope; do not infer absence from coverage or invent a locator.

## Extraction handoff and interpretation limits

- Freeze a pilot codebook, field applicability, and each obtained value's located passage. Record why a rule changed, retain the old receipt, and rerun only its affected fields on both pilot records. **Unreported** means the field applies and the reviewed material provides no eligible value; **not applicable** means the design makes the field irrelevant. **Unavailable** means the material needed for the field wasn't held. A located `0` stays zero.
- Declare required fields by design. For a comparative assignment study retain arm-specific baseline attributes and denominators; for an observational study retain cohort size and omit assignment arms as not applicable. For an abstract-only record keep the stated design and mark inaccessible required details unavailable, not zero. When an enrollment count conflicts with a second located report, keep both and leave the count unresolved.
- Keep labels, report counts, and indicators as separate source types. Each row retains a locator, units where applicable, and the population scope (or explicit missing scope). A report count without a denominator cannot support incidence. Do not pool rates across incompatible populations, units, or periods.

## Replay from a checkout

From the repository root run `node --test test/research-evidence-extraction/scripts/check-held-evidence-reconciliation.test.mjs`. The fixture supplies held inputs and checks expected decisions and locators, including malformed, unavailable, and conflicting cases. The helper makes no external requests and performs no external action. Keep upstream references in the private audit rather than copying them into fixtures or evidence receipts.
