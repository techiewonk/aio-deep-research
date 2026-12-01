# Replay a held stewardship portfolio

From the checkout root, replay the shared fictional fixture:

```sh
node --test test/research-post-publication-monitoring/scripts/check-artifact-maintenance-and-coverage-ledgers.test.mjs
```

The local module `scripts/check-artifact-maintenance-and-coverage-ledgers.mjs` exports five pure projections. Supply held records and keep them alongside each output so tags, revisions, dates and `ref` locators remain auditable. The projections do not authenticate evidence, discover missing sources, perform checks against a live service, or issue notices.

## Prioritize artifact upkeep

Pass `maintenanceQueue` the canonical `outputs`, their dated `findings`, and `asOf`. Each finding names the artifact and current revision, defect, impact, evidence locator, observation date, owner, check date, closure test and next revision. Choose the impact from the evidenced downstream consequence: `downstream-breaking`, `material`, then `cosmetic`. Within one impact band, the oldest observation comes first; identity breaks ties. Record shared copies using the same canonical artifact and revision. Repeated findings collapse, but different defects do not. An explicit shared `overlap` label on distinct supplements makes consolidation a recommendation; keep separate closure tests even if the artifacts are later combined. Other rows recommend refresh. All checks stay pending. In the fixture the broken appendix pointer takes priority over the obsolete citation and stale label even though both observations are older.

## Reconcile repository observations

Pass `repositoryLedger` two tagged snapshots with `items` and `coverage`, plus a separate `reports` list. An item carries a repository key, kind (`issue`, `pr`, `release`), display number, state and locator; comments carry a stable ID, locator and confirmation flag. Use distinct kinds even when the display numbers match. Identical observations collapse within a snapshot; conflicting repeats are rejected. The report shows state changes and newly confirmed comments with locators; merely replacing a snapshot locator does not establish a change. Items missing in the later snapshot are not inferred removed. Supply `unavailable` scope records with their locator. Enter an unverified report with its own scope, evidence locator, owner, dated next check and any scope gap (`null` if none recorded). The plain-text report keeps it separate from releases and confirmed changes.

## Map rule changes to exact revisions

Pass `requirementRecord` held `rules`, `revisions`, `checks`, and an `asOf` date. Each rule pins its notice, announcement and effective dates, artifact kind, submission class and planned mitigation. Match the kind and submission class exactly, then exclude revisions whose planned submission is before the effective date. Keep owners and actions on the affected revisions, including those affected by an announced but not yet binding rule. A verification needs a passing, pinned check for that rule, artifact and revision between the effective and as-of dates inclusive. Use the latest eligible date; conflicting outcomes on that date cannot verify closure. Reopen a recorded closure claim that lacks qualifying support. These labels refer only to the supplied exercise records, not institutional interpretation or actual compliance.

## Separate outage, recovery and lost coverage

Pass `availabilityRecord` a fixed minute grid (`startMinute`, `slotMinutes`, `slotCount`), a consecutive failure threshold (`outageSlots`), observed `probes`, `alerts`, and the escalation owner. Probe states are `failed`, `partial` or `healthy`. An isolated failure and partial service count as degradation. A qualifying run marks only its observed failed slots as outage; a missing sample interrupts the run and records a coverage gap. An alert receipt must name the outage onset and fall within the observed outage at or after the threshold slot. Missing evidence fails the modeled drill, not a live delivery test. A healthy probe with an exact revision and locator establishes synthetic restoration after the failed run, provided there is no intervening gap or new failed run. Report observed outage-slot minutes separately from elapsed onset-to-restoration minutes, which can include partial recovery. Only the selected fields are returned; use nonprivate fixture locators and omit diagnostic payloads.

## Draft a saved-topic change digest

Pass `literatureDigest` a saved `topic`, prior reported work-version pairs, current captures and an inclusive capture `cutoff`. Use the same canonical work ID across snapshots and a distinct version ID for each revision. Current rows name their observation date, channel and locator. The digest suppresses already reported pairs, keeps a new version with its distinct receipts, and excludes post-cutoff captures. Supply unavailable channels explicitly with a coverage locator and, if appropriate, a manual fallback proposal. Missing channel coverage is not a negative search result; a proposed fallback has not run. The output is neither a live surveillance result nor a distributed digest.
