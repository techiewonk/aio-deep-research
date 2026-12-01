# Copyedit budget and rule review

Use this read-only checker on a selected passage, not a whole manuscript. Freeze each input as a regular UTF-8 file and record its own full lowercase SHA-256. Hash the exact bytes; line endings, trailing newlines, and the order of profile entries matter. Offsets in the report are zero-based UTF-8 byte ranges, with the end excluded.

Run these commands from the repository checkout. Replace uppercase placeholders with file paths, pins, or values; quote paths or values containing spaces.

## Audit a passage and abstract

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs audit PASSAGE PASSAGE_SHA ABSTRACT ABSTRACT_SHA CAP "EXPANSION" PREFERRED_ACRONYM
```

Pass plain prose for the passage and the abstract body only for the count. Supply the intended expansion and acronym, e.g. `"bench timing index" BTI`. The report locates adjacent repeated words and mismatched acronyms in exact `expansion (ACRONYM)` definitions, with `before` and `after` text. It does not guess whether an isolated acronym refers to the same concept. The abstract reports its word count, cap, and excess; a positive `overBy` means it exceeds the cap. The command returns a report, not an edited passage or abstract.

## Verify a proposed cut

Prepare a separate candidate and a version 1 `scoped-copyedit-worklist` as in [Located copyedit review](located-copyedit-review.md). Select the exact source span that must survive, such as the full failed robustness result or the phrase delimiting the estimate's applicability. Specify it in `protectedSpan`; narrow the surrounding edits so they do not overlap it. Run separately with one pinned worklist per protected span and require all checks to pass.

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs trim SOURCE SOURCE_SHA CANDIDATE CANDIDATE_SHA CAP WORKLIST WORKLIST_SHA
```

Use the same unit of text for both files. The checker counts whitespace-separated tokens; a stand-alone citation marker counts as one token. Check the venue's counting convention separately if it differs. `candidate-within-cap` means the candidate passed the budget and declared-edit checks. `blocked` (exit 1) reports why the candidate is unsafe or over budget, how far the attempted candidate is over the cap (`candidateOverBy`), and how many words the retained source is still over the cap (`remainingWords`). For example, an unsafe 240-word candidate for a 300-word source and a 240-word cap leaves a 60-word gap, not a zero-word gap. Keep the source intact and ask for another cut or a cap decision; do not present the blocked candidate as the revision. Invalid inputs or stale pins also return exit 1 but do not produce a review report.

The checker neither chooses edits nor knows which clauses are scientifically necessary. Review the claim and its evidence before accepting a candidate, including qualifying words and units the literal token checker may not recognize. Nothing is written back to the source, candidate, or worklist.

## Review a pinned rule profile

```sh
node skills/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.mjs rules SOURCE SOURCE_SHA PROFILE PROFILE_SHA
```

Example profile (plain UTF-8):

```text
copyedit-rules-v1
agreement: on
compound: finite element => technical-term
```

Version 1 checks a small literal agreement pattern (`The counts/values/totals` followed by `is/was/has`) and reports the correction as `true-positive`. It also reports hyphenation suggestions for listed two-word compounds. A profile entry marked `technical-term` records that suggestion as a `false-positive`; mark a compound `review` to leave the suggestion at `needs-review` instead. These dispositions are only for these rules on the pinned inputs, not general grammar or terminology judgments. Review before approving anything; neither the prose nor its citekeys are changed by the command.

## Checkout tests

```sh
node --test test/research-manuscript-drafting/scripts/check-copyedit-budget-and-rule-review.test.mjs test/research-manuscript-drafting/located-copyedit-review.test.mjs
```

The first suite exercises the audit, the 300-to-240 budget and blocker, the boundary-condition check, and the pinned rule profile. The second supplies the common fidelity fixture: accept an agreement correction and independently flag the altered hedge, lost unit, and changed citekey at their exact source spans.
