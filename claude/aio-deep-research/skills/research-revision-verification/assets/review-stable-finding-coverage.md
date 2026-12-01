# Stable findings and review coverage

A change of location does not close a finding. At the round cap, keep the original finding ID, name the unchecked material, and stop without declaring readiness—even when a separate wording fix was recorded as closed.

From the source checkout root, run `node --test test/research-revision-verification/review-stable-finding-coverage.test.mjs`. The fixtures use small synthetic text files and declarations. The PDF snapshots are text stand-ins, not actual renders. Nothing dispatches a review, runs a model, or promotes a draft.

## At the round cap

- Keep the concern and its closure criterion under `missing-count` as its locator moves from `Setup:2` to `Results:3`. Pin each round to its own source bytes. Treat the locator as metadata, not as the finding's identity.
- Record a separate closure declaration for `subject-agreement`. Give it its own evidence pin; never use it to clear `missing-count`.
- The bounded-round checker reports `budget-exhausted` with `missing-count` open and `appendix-unchecked` missing. The scoped-evidence checker independently names `appendix.txt` as uncited. A declared read of the current body does not cover it. The moved-paragraph case without the wording receipt is tested separately.

## Separate review records

| Scenario | What the replay retains or reports |
| --- | --- |
| The second revision fixes wording and scores higher, but introduces a declared unsupported claim | Keep both revision records and both verdicts; retain the earlier source pin despite the higher score. This does not declare that earlier source ready. |
| Two judgments refer to the frozen criteria and current source, both before the scheduled reveal | Keep both judgments. Mark the assessor with recorded early exposure `unblinded` even if that assessor declared blinding. Scheduled reveal and individual exposure are separate. |
| Two lenses flag the same omission | Keep one issue ID with both assessment rows. One lens reports body and appendix coverage; the other reports body only. Agreement is not evidence of closure or additional coverage. |
| A reviewer reports reading the prior PDF snapshot and the author reports a current-source self-check | Keep the two revision and artifact scopes. Both current-render scopes remain unchecked by a non-self assessment; no independent current-render review is established. |
| Two assessments of the exact current source precede reconciliation; the second is a same-model fallback | Preserve both verdicts and dissent, record the declared execution modes and model labels, and leave independence `not-established`. Different reviewer labels are not independent-review evidence. |

## Replay boundaries

Keep exact source, render-proxy, criteria, response, evidence, and record digests separately from the replay inputs. Compare exact bytes on replay, including whitespace; do not regenerate the expected pins from changed inputs. The bounded and scoped checkers handle the cap and path coverage. The supplemental checker handles two declared assessments of one stable finding, exposure ordering, and retention after a declared regression. Its success means the synthetic record is consistent, not that any review requirement passed. Record history, timing, exposure, actual reads, render equivalence, evidence quality, and reviewer identity or independence still need verification outside the exercise. There is no readiness, promotion, or release decision.
