# Located copyedit review

Use this workflow to review a frozen draft for clarity without silently changing its claims. Keep the original file, a separate candidate, and a worklist. For each suggestion, record a unique ID, the exact source literal (`before`), a zero-based UTF-8 byte range (`start` inclusive, `end` exclusive), the proposed replacement (`after`), and a separate `decision` (`approved`, `declined`, or `pending`). Record why you declined or deferred a suggestion; keep those rows in the worklist.

Use the version 1 `scoped-copyedit-worklist` envelope with `schemaVersion: 1`, `sourceSha256`, `candidateSha256`, and `edits`. From the installed skill directory, run:

```sh
node scripts/verify-copyedit.mjs SOURCE CANDIDATE WORKLIST
```

The checker is read-only. It checks that each location matches the frozen source, that only approved edits reconstruct the candidate, and that selected math, number, and citation tokens are intact. For each reviewer-selected literal that must remain unchanged (such as a hedge, unit, or scope restriction), add its `{start, end, before}` as `protectedSpan`. Use one worklist per protected span with the same source, candidate, and edits. Run all the checks and stop if any fail; a matching literal elsewhere does not protect the selected occurrence. A replacement that overlaps a protected span must be narrowed, even if the replacement repeats the literal. Do not substitute a byte check for reviewing the scope of a claim or the evidence attached to it.

## Worked cases

- **Word budget:** Count whitespace-separated tokens in the same passage before and after, including a citation key as one token. The synthetic checkout fixture reports **220 before, 180 after, target 180**. It removes redundant text without touching the control-group exception or its accompanying `[@local:pilot]` marker. If safe cuts cannot meet the budget, report the target and actual counts, the located exception and citation, and why further cuts would change the meaning. Leave the protected wording intact.
- **Agreement and notation:** Approve `is` → `are` in “The values is bounded by $x_i$ [@local:proof].” Decline `$x_i$` → `$x_j$` as a distinct suggestion. The candidate keeps the notation and citation; approving the math change instead fails token verification.
- **Sentence split:** Split after the citation in “The median was 4 ms lower than the baseline in the sampled sites [@local:log], and the sample had gaps, and those gaps were logged.” Keep the comparison, `4 ms`, scope restriction, and citation together. Decline deletion of the restriction; run a protected-span check on that exact occurrence.
- **Common gate:** Changing `was` to `were` passes in the synthetic source “Résumé: The counts was higher. The difference may reach 4 ms [@local:log].” Separately test `may` → `will` at bytes `[48, 51)`, deletion of ` ms` at `[59, 62)`, and `[@local:log]` → `[@local:other]` at `[63, 75)`. Each must flag its exact source range. Reviewers select these spans; the checker does not discover hedges or units.

### Literal concision and scoped prefix examples

For a [venue concision request](revision-bound-manuscript-preflight.md#review-a-venues-concision-request), align source and candidate lines under exact revision pins. Removing only the declared filler prefix passes the literal check; changing `associated with` to `caused` and dropping the exact subgroup clause are separate located findings. Other changed lines remain unclassified. A separate meaning and scope review is required.

The [offline manuscript fixture](offline-manuscript-text-and-page-checks.md#offline-manuscript-checks) keeps its scoped-copyedit input in the second JSON block. Its one anchored prefix deletion leaves the claim and unrelated Methods and Notes bytes unchanged. This is a proposal, not evidence of human approval.

## Review-only example

Freeze the source below (UTF-8, LF line endings, with a final LF). The following diagnostics are reviewer-supplied and attached to that exact revision, not judgments about who wrote the text.

```text
Résumé
The first second check, which was the check after the reset, came before it.
They recorded the count after it changed.
The log was short. The note was short. The table was short.
```

```json
[
  {"id":"event-order","severity":"high","start":9,"end":85,"before":"The first second check, which was the check after the reset, came before it.","reason":"Conflicting timing makes the order of the checks unclear."},
  {"id":"unclear-referent","severity":"high","start":86,"end":127,"before":"They recorded the count after it changed.","reason":"The reader cannot tell what changed."},
  {"id":"repeated-cadence","severity":"low","start":128,"end":187,"before":"The log was short. The note was short. The table was short.","reason":"Three consecutive sentences repeat the same cadence."}
]
```

Keep these diagnostics separate from any rewrite. To verify their locations in review-only mode, put them in `edits` with `after` equal to `before` and `decision` set to `pending`, and use an exact copy of the source as the candidate. The expected result is `not-ready` with `author-decisions-pending` only. A mismatched span or a changed candidate is an additional failure, not a suggestion to apply the rewrite. The verifier checks the spans and unchanged candidate, not the severity, reason, or completeness of the review.

From the repository checkout, run `node --test test/research-manuscript-drafting/located-copyedit-review.test.mjs` to verify these synthetic cases. The fixture does not evaluate live prose, infer authorship, or certify citation support.
